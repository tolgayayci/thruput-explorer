// HTTP server: the JSON API under /api, live updates over SSE, and the built web app for everything else.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { parseConfig, publicRpc, type Config } from "./config.ts";
import { connect, type Chain } from "./rpc.ts";
import { Follower } from "./follower.ts";
import * as api from "./api.ts";

let cfg: Config;
try {
  cfg = parseConfig(process.argv.slice(2), process.env);
} catch (e: any) {
  process.stderr.write(`${e.message}\n`);
  process.exit(2);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = cfg.webDir ?? path.resolve(here, "../../web/dist");
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".txt": "text/plain",
};

let ctx: api.Ctx | null = null;
let startError: string | null = null;

async function boot() {
  for (let attempt = 1; ; attempt++) {
    try {
      const chain: Chain = await connect(cfg.rpcUrl);
      const follower = new Follower(chain);
      await follower.start();
      ctx = { cfg, chain, follower };
      startError = null;
      console.log(`[explorer] reading ${publicRpc(cfg.rpcUrl)} · tip #${follower.tip} · network ${api.status(ctx).network}`);
      return;
    } catch (e: any) {
      startError = `Cannot reach the RPC at ${publicRpc(cfg.rpcUrl)}.`;
      const local = /localhost|127\.0\.0\.1/.test(cfg.rpcUrl) && fs.existsSync("/.dockerenv");
      console.error(`[explorer] ${startError} (${e?.message ?? e})${local ? " Inside Docker, localhost is the container itself: use http://host.docker.internal:<port> (with --add-host=host.docker.internal:host-gateway on Linux) or --network host." : ""} Retrying in 5 s.`);
      await new Promise((r) => setTimeout(r, Math.min(30_000, 5000 * attempt)));
    }
  }
}

function send(req: http.IncomingMessage, res: http.ServerResponse, status: number, body: string | Buffer, type: string, cache = "no-store") {
  const accept = String(req.headers["accept-encoding"] ?? "");
  const headers: Record<string, string> = { "content-type": type, "cache-control": cache, "x-content-type-options": "nosniff" };
  let out: string | Buffer = body;
  if (accept.includes("gzip") && Buffer.byteLength(body) > 1024 && /json|text|javascript|svg/.test(type)) {
    out = zlib.gzipSync(body);
    headers["content-encoding"] = "gzip";
    headers["vary"] = "accept-encoding";
  }
  res.writeHead(status, headers);
  res.end(out);
}

const json = (req: http.IncomingMessage, res: http.ServerResponse, status: number, data: unknown, cache = "no-store") =>
  send(req, res, status, JSON.stringify(data), "application/json; charset=utf-8", cache);

const staticCache = new Map<string, Buffer>();
function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, pathname: string) {
  let file = path.join(webDir, path.normalize(pathname).replace(/^(\.\.[/\\])+/, ""));
  if (!file.startsWith(webDir)) file = path.join(webDir, "index.html");
  let isIndex = false;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // Client-side routes (/tx/…, /block/…) all load the app shell.
    if (path.extname(pathname) && !pathname.endsWith(".html")) {
      return send(req, res, 404, "Not found", "text/plain");
    }
    file = path.join(webDir, "index.html");
    isIndex = true;
  }
  if (!fs.existsSync(file)) return send(req, res, 503, "The web app is not built. Run: pnpm build", "text/plain");
  let buf = staticCache.get(file);
  if (!buf) { buf = fs.readFileSync(file); if (!isIndex) staticCache.set(file, buf); }
  const ext = path.extname(file);
  const immutable = pathname.startsWith("/assets/");
  send(req, res, 200, buf, MIME[ext] ?? "application/octet-stream", immutable ? "public, max-age=31536000, immutable" : "no-cache");
}

function sse(req: http.IncomingMessage, res: http.ServerResponse) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" });
  res.write("retry: 3000\n\n");
  if (!ctx) { res.write(`data: ${JSON.stringify({ type: "starting" })}\n\n`); }
  const off = ctx?.follower.on((ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`));
  const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
  req.on("close", () => { off?.(); clearInterval(ping); });
}

async function route(req: http.IncomingMessage, res: http.ServerResponse) {
  const u = new URL(req.url ?? "/", "http://x");
  const p = u.pathname;
  if (req.method !== "GET" && req.method !== "HEAD") return send(req, res, 405, "Method not allowed", "text/plain");
  if (p === "/healthz") return json(req, res, ctx ? 200 : 503, { ok: !!ctx, error: startError, tip: ctx?.follower.tip.toString() ?? null });
  if (!p.startsWith("/api/")) return serveStatic(req, res, p);
  if (p === "/api/live") return sse(req, res);
  if (!ctx) return json(req, res, 503, { error: startError ?? "Starting up: reading the latest blocks…", kind: "starting" });
  const m = (re: RegExp) => p.match(re);
  let r: RegExpMatchArray | null;
  try {
    if (p === "/api/status") return json(req, res, 200, api.status(ctx));
    if (p === "/api/home") return json(req, res, 200, await api.home(ctx));
    if (p === "/api/blocks") return json(req, res, 200, await api.blocks(ctx, u));
    if (p === "/api/txs") return json(req, res, 200, await api.latestTxs(ctx, u));
    if (p === "/api/contracts") return json(req, res, 200, api.contracts(ctx));
    if (p === "/api/search") return json(req, res, 200, await api.search(ctx, u));
    if ((r = m(/^\/api\/block\/([^/]+)\/count$/))) return json(req, res, 200, await api.blockCount(ctx, r[1]!), "public, max-age=3600");
    if ((r = m(/^\/api\/block\/([^/]+)$/))) return json(req, res, 200, await api.block(ctx, decodeURIComponent(r[1]!), u));
    if ((r = m(/^\/api\/tx\/([^/]+)$/))) return json(req, res, 200, await api.tx(ctx, decodeURIComponent(r[1]!)));
    if ((r = m(/^\/api\/address\/([^/]+)\/(txs|incoming|events)$/))) return json(req, res, 200, await api.addressMore(ctx, decodeURIComponent(r[1]!), r[2]!, u));
    if ((r = m(/^\/api\/address\/([^/]+)$/))) return json(req, res, 200, await api.address(ctx, decodeURIComponent(r[1]!)));
    return json(req, res, 404, { error: "Unknown API path.", kind: "not-found" });
  } catch (e: any) {
    if (e instanceof api.HttpError) return json(req, res, e.status, { error: e.message, kind: e.kind, ...e.extra });
    console.error("[explorer]", p, e?.message ?? e);
    return json(req, res, 502, { error: "The RPC did not answer. Try again in a moment.", kind: "rpc" });
  }
}

const server = http.createServer((req, res) => {
  route(req, res).catch((e) => {
    console.error("[explorer] unhandled", e);
    if (!res.headersSent) send(req, res, 500, "Internal error", "text/plain");
  });
});
server.listen(cfg.port, cfg.host, () => {
  console.log(`[explorer] http://${cfg.host === "0.0.0.0" ? "localhost" : cfg.host}:${cfg.port} · RPC ${publicRpc(cfg.rpcUrl)}`);
});
void boot();

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { server.close(); process.exit(0); });
