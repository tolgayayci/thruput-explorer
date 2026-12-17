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
import { llmsTxt, pageFor, redirectFor, render, ROBOTS } from "./pages.ts";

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

/** Sent with every response. The site may not be framed; browsers keep to HTTPS once they have seen it. */
const SECURITY: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "content-security-policy": "frame-ancestors 'none'",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};
/** The API and llms.txt are public, read-only data: any site may read them from the browser. */
const CORS: Record<string, string> = { "access-control-allow-origin": "*" };
const isPublicData = (req: http.IncomingMessage) => /^\/(api\/|llms\.txt)/.test(req.url ?? "");

function send(req: http.IncomingMessage, res: http.ServerResponse, status: number, body: string | Buffer, type: string, cache = "no-store") {
  const accept = String(req.headers["accept-encoding"] ?? "");
  const headers: Record<string, string> = { ...SECURITY, ...(isPublicData(req) ? CORS : {}), "content-type": type, "cache-control": cache };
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

/** The public origin, as the visitor sees it (behind a proxy or tunnel too). */
function originOf(req: http.IncomingMessage) {
  const proto = String(req.headers["x-forwarded-proto"] ?? "http").split(",")[0]!.trim() === "https" ? "https" : "http";
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost").split(",")[0]!.trim();
  return `${proto}://${/^[a-z0-9.\-]+(:\d+)?$/i.test(host) ? host : "localhost"}`;
}

const staticCache = new Map<string, Buffer>();
async function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, u: URL) {
  const pathname = u.pathname;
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
  if (isIndex) {
    // The app shell, with this page's title, preview tags and a text summary for readers without JavaScript.
    const page = await pageFor(ctx, u).catch(() => null);
    const html = render(buf.toString("utf8"), page, originOf(req), pathname + (pathname === "/search" ? u.search : ""));
    return send(req, res, page?.status ?? 200, html, MIME[".html"]!, "no-cache");
  }
  const ext = path.extname(file);
  const immutable = pathname.startsWith("/assets/");
  send(req, res, 200, buf, MIME[ext] ?? "application/octet-stream", immutable ? "public, max-age=31536000, immutable" : "no-cache");
}

function sse(req: http.IncomingMessage, res: http.ServerResponse) {
  res.writeHead(200, { ...SECURITY, ...CORS, "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" });
  res.write("retry: 3000\n\n");
  if (!ctx) { res.write(`data: ${JSON.stringify({ type: "starting" })}\n\n`); }
  const off = ctx?.follower.on((ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`));
  const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
  req.on("close", () => { off?.(); clearInterval(ping); });
}

async function route(req: http.IncomingMessage, res: http.ServerResponse) {
  const u = new URL(req.url ?? "/", "http://x");
  const p = u.pathname;
  if (req.method === "OPTIONS" && isPublicData(req)) {
    res.writeHead(204, { ...SECURITY, ...CORS, "access-control-allow-methods": "GET, HEAD", "access-control-allow-headers": "accept, content-type", "access-control-max-age": "86400" });
    return res.end();
  }
  if (req.method !== "GET" && req.method !== "HEAD") return send(req, res, 405, "Method not allowed", "text/plain");
  if (p === "/healthz") return json(req, res, ctx ? 200 : 503, { ok: !!ctx, error: startError, tip: ctx?.follower.tip.toString() ?? null });
  if (p === "/robots.txt") return send(req, res, 200, ROBOTS, "text/plain; charset=utf-8", "public, max-age=3600");
  if (p === "/llms.txt") return send(req, res, 200, llmsTxt(ctx, originOf(req)), "text/plain; charset=utf-8", "public, max-age=300");
  const to = redirectFor(p);
  if (to) { res.writeHead(301, { ...SECURITY, location: to + u.search, "cache-control": "public, max-age=86400" }); return res.end(); }
  if (!p.startsWith("/api/")) return serveStatic(req, res, u);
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
