import { test } from "node:test";
import assert from "node:assert/strict";
import { parseConfig, networkName, publicRpc, isLocalHost, FUTURENET_RPC, FUTURENET_HASH } from "../src/config.ts";

test("defaults to the Futurenet RPC on port 8080", () => {
  const c = parseConfig([], {});
  assert.equal(c.rpcUrl, FUTURENET_RPC);
  assert.equal(c.port, 8080);
  assert.equal(c.host, "0.0.0.0");
  assert.equal(c.networkName, null);
});

test("--rpc-url, --rpc and --key=value forms", () => {
  assert.equal(parseConfig(["--rpc-url", "http://localhost:9545"], {}).rpcUrl, "http://localhost:9545");
  assert.equal(parseConfig(["--rpc-url=http://localhost:9545"], {}).rpcUrl, "http://localhost:9545");
  assert.equal(parseConfig(["--rpc", "http://10.0.0.5:9545"], {}).rpcUrl, "http://10.0.0.5:9545");
});

test("flags win over environment variables", () => {
  const c = parseConfig(["--port", "9000"], { PORT: "7000", RPC_URL: "http://devnet:9545", NETWORK_NAME: " My net " });
  assert.equal(c.port, 9000);
  assert.equal(c.rpcUrl, "http://devnet:9545");
  assert.equal(c.networkName, "My net");
});

test("rejects bad input with a readable message", () => {
  assert.throws(() => parseConfig(["--rpc-url", "ftp://x"], {}), /http\(s\) URL/);
  assert.throws(() => parseConfig(["--rpc-url", "not a url"], {}), /http\(s\) URL/);
  assert.throws(() => parseConfig(["--port", "0"], {}), /1-65535/);
  assert.throws(() => parseConfig(["--port", "abc"], {}), /1-65535/);
  assert.throws(() => parseConfig(["--nope", "1"], {}), /Unknown option --nope/);
  assert.throws(() => parseConfig(["devnet"], {}), /Unknown argument/);
  assert.throws(() => parseConfig(["--rpc-url"], {}), /needs a value/);
  assert.throws(() => parseConfig(["--rpc-url", "--port", "1"], {}), /needs a value/);
});

test("network name: Futurenet by hash, local by host, else custom", () => {
  const cfg = (rpcUrl: string, name: string | null = null) => ({ rpcUrl, port: 1, host: "", networkName: name, webDir: null });
  assert.equal(networkName(cfg(FUTURENET_RPC), FUTURENET_HASH), "Futurenet");
  assert.equal(networkName(cfg("http://127.0.0.1:9545"), "x"), "Local devnet");
  assert.equal(networkName(cfg("http://host.docker.internal:9545"), "x"), "Local devnet");
  assert.equal(networkName(cfg("https://rpc.example.com"), "x"), "Custom network");
  assert.equal(networkName(cfg("https://rpc.example.com", "Staging"), FUTURENET_HASH), "Staging");
});

test("local host detection", () => {
  for (const h of ["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "10.1.2.3", "192.168.1.9", "172.17.0.1", "172.20.0.1", "172.31.255.1", "devnet", "node.local", "host.docker.internal"]) assert.ok(isLocalHost(h), h);
  for (const h of ["rpc.thruput.network", "172.32.0.1", "8.8.8.8", "100.10.0.1"]) assert.ok(!isLocalHost(h), h);
});

test("public RPC keeps only the origin (paths can hold API keys)", () => {
  assert.equal(publicRpc("https://rpc.example.com/v1/SECRETKEY?x=1"), "https://rpc.example.com");
  assert.equal(publicRpc("nonsense"), "configured RPC");
});
