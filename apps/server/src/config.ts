// Command line and environment. Flags win over environment variables.
//   thruput-explorer --rpc-url http://host.docker.internal:9545 --port 8080
export const FUTURENET_RPC = "https://rpc.thruput.network";
export const FUTURENET_HASH = "DFizVugYrvktaiKivvCx2P1ApArLuyYmH6vN3HN7FcNT";

export type Config = { rpcUrl: string; port: number; host: string; networkName: string | null; webDir: string | null };

const HELP = `Thruput Explorer

Usage: thruput-explorer [options]

  --rpc-url <url>        JSON-RPC endpoint to read from (env RPC_URL; alias --rpc)
                         default: ${FUTURENET_RPC} (Futurenet)
  --network-name <name>  Name shown in the header (env NETWORK_NAME)
                         default: detected (Futurenet, Local devnet, ...)
  --port <port>          HTTP port (env PORT), default 8080
  --host <host>          Listen address (env HOST), default 0.0.0.0
  -h, --help             Show this help

A devnet on your machine, from Docker:
  docker run -p 8080:8080 thruput-explorer --rpc-url http://host.docker.internal:9545
  (Linux: add --add-host=host.docker.internal:host-gateway, or use --network host)
`;

export function parseConfig(argv: string[], env: NodeJS.ProcessEnv): Config {
  const args = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "-h" || a === "--help") {
      process.stdout.write(HELP);
      process.exit(0);
    }
    const m = a.match(/^--([a-z-]+)(?:=(.*))?$/);
    if (!m) throw new Error(`Unknown argument "${a}". Run with --help.`);
    const key = m[1] === "rpc" ? "rpc-url" : m[1]!;
    if (!["rpc-url", "network-name", "port", "host", "web-dir"].includes(key)) throw new Error(`Unknown option --${key}. Run with --help.`);
    const val = m[2] ?? argv[++i];
    if (val === undefined || val.startsWith("--")) throw new Error(`--${key} needs a value`);
    args.set(key, val);
  }
  const rpcUrl = (args.get("rpc-url") ?? env.RPC_URL ?? FUTURENET_RPC).trim();
  try {
    const u = new URL(rpcUrl);
    if (!/^https?:$/.test(u.protocol)) throw new Error();
  } catch {
    throw new Error(`--rpc-url must be an http(s) URL, got "${rpcUrl}"`);
  }
  const port = Number(args.get("port") ?? env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("--port must be 1-65535");
  return {
    rpcUrl,
    port,
    host: args.get("host") ?? env.HOST ?? "0.0.0.0",
    networkName: (args.get("network-name") ?? env.NETWORK_NAME ?? "").trim() || null,
    webDir: args.get("web-dir") ?? env.WEB_DIR ?? null,
  };
}

export function networkName(cfg: Config, networkHash: string | null): string {
  if (cfg.networkName) return cfg.networkName;
  if (networkHash === FUTURENET_HASH) return "Futurenet";
  const host = new URL(cfg.rpcUrl).hostname;
  if (isLocalHost(host)) return "Local devnet";
  return "Custom network";
}

/** Loopback, private ranges, Docker host aliases and bare service names (e.g. "devnet" in compose). */
export function isLocalHost(host: string) {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  return /^(localhost|127\.|0\.0\.0\.0$|::1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|host\.docker\.internal$)/.test(h) || h.endsWith(".local") || h.endsWith(".localhost") || !h.includes(".") && !h.includes(":");
}

/** The RPC origin only: paths and queries can carry API keys. */
export function publicRpc(url: string) {
  try { return new URL(url).origin; } catch { return "configured RPC"; }
}
