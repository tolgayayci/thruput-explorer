// Server-rendered summaries of each page, for readers that do not run JavaScript: AI agents,
// search engines and link previews. The React app replaces this markup when it starts.
import * as api from "./api.ts";
import { publicRpc } from "./config.ts";

export type Page = { status: number; title: string; description: string; body: string; json?: string };
export type Redirect = { redirect: string };

const SITE = "ThruputScan";
const TIMEOUT_MS = 4000;

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const short = (s: string) => (s.length > 16 ? `${s.slice(0, 6)}…${s.slice(-4)}` : s);
const int = (n: unknown) => (n == null ? "?" : Number(n).toLocaleString("en-US"));
const utc = (ms: number | null | undefined) => (ms ? new Date(ms).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC") : "unknown time");
const a = (href: string, text: string) => `<a href="${esc(href)}">${esc(text)}</a>`;
const addr = (x: string, name?: string | null) => a(`/address/${x}`, name ? `${name} (${x})` : x);
const dl = (rows: [string, string][]) => `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>`;
const ul = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>` : "<p>None.</p>");

/** Old URLs from explorer.thruput.network, answered with a permanent redirect. */
export function redirectFor(p: string): string | null {
  let m: RegExpMatchArray | null;
  if ((m = p.match(/^\/block\/([^/]+)\/transactions\/?$/))) return `/block/${m[1]}#txs`;
  if ((m = p.match(/^\/(?:wallet|contract)\/([^/]+)\/?$/))) return `/address/${m[1]}`;
  return null;
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), TIMEOUT_MS))]);
}

export async function pageFor(ctx: api.Ctx | null, u: URL): Promise<Page | null> {
  const p = u.pathname.replace(/\/+$/, "") || "/";
  if (!ctx) return null;
  let m: RegExpMatchArray | null;
  try {
    if (p === "/") return home(ctx);
    if (p === "/blocks") return blocks(ctx);
    if (p === "/txs") return txs(ctx);
    if (p === "/contracts") return contracts(ctx);
    if (p === "/search") return { status: 200, title: `Search · ${SITE}`, description: "Search Thruput blocks, transactions, addresses and contracts.", body: `<h1>Search</h1><p>Results for this query: ${a(`/api/search?q=${encodeURIComponent(u.searchParams.get("q") ?? "")}`, "JSON")}.</p>` };
    if ((m = p.match(/^\/tx\/([^/]+)$/))) return await withTimeout(tx(ctx, decodeURIComponent(m[1]!)));
    if ((m = p.match(/^\/block\/([^/]+)$/))) return await withTimeout(block(ctx, decodeURIComponent(m[1]!).replace(/[,_\s#]/g, "")));
    if ((m = p.match(/^\/address\/([^/]+)$/))) return await withTimeout(address(ctx, decodeURIComponent(m[1]!)));
    return { status: 404, title: `Page not found · ${SITE}`, description: "This page does not exist.", body: `<h1>Page not found</h1><p>Try ${a("/", "the home page")}.</p>` };
  } catch (e: any) {
    if (e instanceof api.HttpError && e.status < 500) {
      return { status: 404, title: `Not found · ${SITE}`, description: e.message, body: `<h1>Not found</h1><p>${esc(e.message)}</p>` };
    }
    return null; // RPC slow or down: serve the plain app shell.
  }
}

function intro(ctx: api.Ctx) {
  const st = api.status(ctx);
  return `<p>${SITE} is a community block explorer for Project Thruput, reading ${esc(st.network)} from ${esc(publicRpc(ctx.cfg.rpcUrl))}. Not run by the Thruput team or SDF. Agents: see ${a("/llms.txt", "/llms.txt")}.</p>`;
}

function home(ctx: api.Ctx): Page {
  const st = api.status(ctx);
  const f = ctx.follower;
  const blocks = f.blocks.slice(-10).reverse();
  const txs = f.latestTxs.slice(0, 10);
  const tip = st.tip?.height;
  return {
    status: 200,
    title: `${SITE} · Thruput ${st.network} block explorer`,
    description: `Blocks, transactions, accounts and contracts on Thruput ${st.network}, in plain words.${tip ? ` Latest block #${int(tip)}.` : ""}`,
    json: "/api/home",
    body: `<h1>${SITE}: Thruput ${esc(st.network)}</h1>${intro(ctx)}`
      + dl([
        ["Latest block", tip ? a(`/block/${tip}`, `#${int(tip)}`) : "starting"],
        ["Block time", st.stats.blockTime ? `${st.stats.blockTime.toFixed(2)} s average` : "?"],
        ["Throughput", st.stats.txPerSec != null ? `${st.stats.txPerSec.toFixed(1)} transactions per second` : "?"],
        ["Version", st.version ? `${esc(st.version.release)} (wire ${esc(st.version.wire)})` : "?"],
        ["Fees", "none: Thruput charges no gas fees"],
      ])
      + `<h2>Latest blocks</h2>` + ul(blocks.map((b) => `${a(`/block/${b.height}`, `Block #${int(b.height)}`)}: ${b.more ? "200+" : int(b.txCount)} transactions, ${esc(utc(b.time))}`))
      + `<h2>Latest transactions</h2>` + ul(txs.map(txLine)),
  };
}

function txLine(t: { hash: string; height: string; text: string; status: string; from?: string | null }) {
  return `${a(`/tx/${t.hash}`, short(t.hash))}: ${esc(t.text)}${t.status === "failed" ? " (failed)" : ""}${t.from ? `, by ${addr(t.from)}` : ""}, block ${a(`/block/${t.height}`, `#${int(t.height)}`)}`;
}

function blocks(ctx: api.Ctx): Page {
  const list = ctx.follower.blocks.slice(-50).reverse();
  return {
    status: 200, title: `Blocks · ${SITE}`, description: "The latest blocks on Thruput, newest first.", json: "/api/blocks",
    body: `<h1>Blocks</h1>${intro(ctx)}` + ul(list.map((b) => `${a(`/block/${b.height}`, `Block #${int(b.height)}`)}: ${b.more ? "200+" : int(b.txCount)} transactions, ${esc(utc(b.time))}`)),
  };
}

function txs(ctx: api.Ctx): Page {
  return {
    status: 200, title: `Transactions · ${SITE}`, description: "The latest transactions on Thruput, in plain words.", json: "/api/txs",
    body: `<h1>Transactions</h1>${intro(ctx)}` + ul(ctx.follower.latestTxs.slice(0, 25).map(txLine)),
  };
}

function contracts(ctx: api.Ctx): Page {
  const { contracts: list, window } = api.contracts(ctx);
  return {
    status: 200, title: `Contracts · ${SITE}`, description: "Contracts called recently on Thruput.", json: "/api/contracts",
    body: `<h1>Contracts</h1>${intro(ctx)}<p>Contracts called in blocks #${int(window.from)} to #${int(window.to)}.</p>`
      + ul(list.slice(0, 50).map((c) => `${addr(c.address, c.name)}: ${int(c.calls)} calls (${Object.entries(c.methods).map(([k, n]) => `${esc(k)} ×${int(n)}`).join(", ")})`)),
  };
}

async function tx(ctx: api.Ctx, hash: string): Promise<Page> {
  const r: any = await api.tx(ctx, hash);
  const t = r.tx;
  const ok = t.status !== "failed";
  const when = r.block?.time ? utc(r.block.time) : null;
  const what = `Sent by ${short(t.from)}: ${t.text}. It ${ok ? "succeeded" : "failed"} in block #${int(t.height)}${when ? ` (${when})` : ""}. No fee was charged.`;
  const calls: string[] = (t.callViews ?? []).map((c: any) => {
    const args = (c.args ?? []).map((x: any) => `${x.name}: ${x.value}`).join(", ");
    const name = c.targetName ?? c.iface ?? short(c.target);
    return `${esc(name)}.${esc(c.method ?? c.selector)}(${esc(args)})${c.returns != null ? ` → ${esc(c.returns)}` : ""} on ${addr(c.target)}`;
  });
  const evs: string[] = (t.eventViews ?? []).map((e: any) => `${esc(e.name ?? "Event")} from ${addr(e.address, e.contractName)}${e.fields?.length ? `: ${esc(e.fields.map((f: any) => `${f.name} = ${f.value}`).join(", "))}` : ""}`);
  return {
    status: 200,
    title: `Transaction ${short(t.hash)}: ${t.text} · ${SITE}`,
    description: what,
    json: `/api/tx/${t.hash}`,
    body: `<h1>Transaction ${esc(t.hash)}</h1><p>${esc(what)}</p>`
      + dl([
        ["Hash", esc(t.hash)],
        ["Status", ok ? "Success" : `Failed${t.failure?.name ? `: ${esc(t.failure.name)}` : ""}`],
        ["Block", a(`/block/${t.height}`, `#${int(t.height)}`)],
        ["Time", esc(when ?? "unknown")],
        ["From", addr(t.from)],
        ["Contract", t.target ? addr(t.target.address, t.target.name) : "none"],
        ["Gas used", `${int(t.gasUsed)} of ${int(t.gasLimit)}`],
        ["Fee", "0 (Thruput charges no gas fees)"],
      ])
      + `<h2>Calls</h2>` + ul(calls) + `<h2>Events</h2>` + ul(evs)
      + `<p>Full data: ${a(`/api/tx/${t.hash}`, "JSON")}.</p>`,
  };
}

async function block(ctx: api.Ctx, h: string): Promise<Page> {
  const r: any = await api.block(ctx, h, new URL("http://x/"));
  const b = r.block;
  const n = r.txCount;
  const groups = (r.mix?.groups ?? []).map((g: any) => `${int(g.n)} ${g.label}`).join(", ");
  const summary = `Block #${int(b.height)} was produced ${utc(b.time)} with ${n == null ? "200+" : int(n)} transactions${groups ? ` (${r.mix?.more ? `of the first ${int(r.mix.sampled)}: ` : ""}${groups})` : ""}. No fees were charged.`;
  return {
    status: 200,
    title: `Block #${int(b.height)} · ${SITE}`,
    description: summary,
    json: `/api/block/${b.height}`,
    body: `<h1>Block #${int(b.height)}</h1><p>${esc(summary)}</p>`
      + dl([
        ["Height", int(b.height)],
        ["Time", esc(utc(b.time))],
        ["Transactions", n == null ? "200+" : int(n)],
        ["Proposer", addr(b.proposer)],
        ["Block hash", esc(b.hash)],
        ["Parent", BigInt(b.height) > 1n ? a(`/block/${BigInt(b.height) - 1n}`, `#${int(BigInt(b.height) - 1n)}`) : "none"],
        ["Next", BigInt(b.height) < BigInt(r.tip) ? a(`/block/${BigInt(b.height) + 1n}`, `#${int(BigInt(b.height) + 1n)}`) : "not produced yet"],
      ])
      + `<h2 id="txs">Transactions</h2>` + ul((r.txs ?? []).map(txLine))
      + (r.next ? `<p>More: ${a(`/api/block/${b.height}?cursor=${encodeURIComponent(r.next)}`, "next page (JSON)")}.</p>` : "")
      + `<p>Full data: ${a(`/api/block/${b.height}`, "JSON")}.</p>`,
  };
}

async function address(ctx: api.Ctx, raw: string): Promise<Page> {
  const r: any = await api.address(ctx, raw);
  const kind = r.kind === "native-token" ? "native token" : r.kind;
  const label = r.name ? `${r.name} (${kind})` : kind === "account" ? "Account" : kind;
  const bal = r.balance ? `${r.balance.formatted} native tokens` : null;
  const methods: string[] = (r.spec?.interfaces ?? []).flatMap((i: any) => i.methods.map((m: any) => `${esc(i.name)}.${esc(m.name)}(${esc(m.args.map((x: any) => `${x.name}: ${x.type}`).join(", "))}) → ${esc(m.returns)}`));
  const sent: string[] = (r.sent?.txs ?? []).map((t: any) => txLine({ ...t, from: null }));
  const incoming: string[] = (r.incoming?.txs ?? []).map(txLine);
  const evs: string[] = (r.events?.events ?? []).map((e: any) => `${a(`/tx/${e.hash}`, short(e.hash))}: ${esc(e.name ?? "Event")}${e.fields?.length ? ` (${esc(e.fields.map((f: any) => `${f.name} = ${f.value}`).join(", "))})` : ""}, block ${a(`/block/${e.height}`, `#${int(e.height)}`)}`);
  const desc = `${label} ${r.address} on Thruput.${bal ? ` Balance ${bal}.` : ""}${r.token?.symbol ? ` Token ${r.token.symbol}.` : ""}`;
  return {
    status: 200,
    title: `${r.name ?? (kind === "account" ? "Account" : "Address")} ${short(r.address)} · ${SITE}`,
    description: desc,
    json: `/api/address/${r.address}`,
    body: `<h1>${esc(label)}: ${esc(r.address)}</h1><p>${esc(desc)}</p>`
      + dl([
        ["Address (Base58)", esc(r.address)],
        ["Address (StrKey)", esc(r.strkey)],
        ["Kind", esc(kind)],
        ...(bal ? [["Balance", esc(bal)] as [string, string]] : []),
        ...(r.token ? [["Token", esc([r.token.name, r.token.symbol, r.token.decimals != null ? `${r.token.decimals} decimals` : null].filter(Boolean).join(", "))] as [string, string]] : []),
        ...(r.codeHash ? [["Code hash", esc(r.codeHash)] as [string, string]] : []),
      ])
      + (methods.length ? `<h2>Methods</h2>` + ul(methods) : "")
      + (r.kind === "account" ? `<h2>Sent transactions</h2>` + ul(sent) + `<h2>Incoming transfers</h2>` + ul(incoming) : (sent.length ? `<h2>Transactions</h2>` + ul(sent) : "") + `<h2>Events</h2>` + ul(evs))
      + `<p>Full data: ${a(`/api/address/${r.address}`, "JSON")}.</p>`,
  };
}

/** Puts the page's title, description, preview tags and text summary into the app shell. */
export function render(shell: string, page: Page | null, origin: string, path: string): string {
  if (!page) return shell;
  const url = origin + path;
  const head = [
    `<meta property="og:site_name" content="${SITE}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(origin)}/og.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="ThruputScan: community block explorer for Project Thruput" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    page.json ? `<link rel="alternate" type="application/json" href="${esc(page.json)}" />` : "",
    `<style>.ssr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}</style>`,
  ].filter(Boolean).join("\n    ");
  return shell
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(page.description)}" />`)
    .replace("</head>", `    ${head}\n  </head>`)
    .replace(/<div id="root"><\/div>/, `<div id="root"><main class="ssr">${page.body}</main></div>`);
}

export function llmsTxt(ctx: api.Ctx | null, origin: string) {
  const network = ctx ? api.status(ctx).network : "Thruput";
  const rpc = ctx ? publicRpc(ctx.cfg.rpcUrl) : "";
  return `# ${SITE}

> Community block explorer for Project Thruput (${network}). Not run by the Thruput team or SDF.

Every page below is served as HTML with a plain-text summary, and has a JSON twin under /api.
Hashes and addresses are Base58 (32 bytes). Addresses also accept Z… StrKey.
Thruput charges no gas fees. ${rpc ? `Data comes from the JSON-RPC at ${rpc}. ` : ""}Futurenet can be reset at any time.

## Pages

- [Home](${origin}/): latest blocks and transactions, network stats
- [Transaction](${origin}/tx/<hash>): what a transaction did, its calls, events and result
- [Block](${origin}/block/<height>): a block and its transactions
- [Address](${origin}/address/<address>): an account, contract or token: balance, methods, history
- [Search](${origin}/search?q=<block, hash, address or contract name>)
- [Blocks](${origin}/blocks), [Transactions](${origin}/txs), [Contracts](${origin}/contracts)

## JSON API

- [GET /api/status](${origin}/api/status): network, version, chain tip, block time, throughput
- [GET /api/tx/<hash>](${origin}/api/tx/<hash>): decoded transaction (calls, arguments, return values, events)
- [GET /api/block/<height>](${origin}/api/block/<height>): block header and its transactions; pass \`?cursor=\` from \`next\` for more
- [GET /api/address/<address>](${origin}/api/address/<address>): account or contract; more history at \`/api/address/<address>/txs\`, \`/incoming\` or \`/events\` with \`?cursor=\`
- [GET /api/blocks](${origin}/api/blocks): latest blocks; \`?before=<height>\` to page back
- [GET /api/txs](${origin}/api/txs): latest transactions; \`?before=<height>\`, \`?busy=hide\` skips load-test blocks
- [GET /api/contracts](${origin}/api/contracts): contracts called recently
- [GET /api/search?q=](${origin}/api/search?q=): what a block number, hash, address or name points to
- GET /api/live: server-sent events, one per new block
`;
}

export const ROBOTS = `User-agent: *
Allow: /
Disallow: /api/live

# For AI agents: /llms.txt
`;
