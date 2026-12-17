import { test } from "node:test";
import assert from "node:assert/strict";
import { esc, llmsTxt, redirectFor, render, ROBOTS } from "../src/pages.ts";

const shell = `<html><head><meta name="description" content="x" /><title>ThruputScan</title></head><body><div id="root"></div></body></html>`;

test("old explorer URLs redirect", () => {
  assert.equal(redirectFor("/block/42/transactions"), "/block/42#txs");
  assert.equal(redirectFor("/wallet/Abc"), "/address/Abc");
  assert.equal(redirectFor("/contract/Abc/"), "/address/Abc");
  assert.equal(redirectFor("/block/42"), null);
  assert.equal(redirectFor("/address/Abc"), null);
});

test("render puts title, tags and summary into the shell", () => {
  const html = render(shell, { status: 200, title: "Block #1 · ThruputScan", description: "A block.", body: "<h1>Block #1</h1>", json: "/api/block/1" }, "https://example.org", "/block/1");
  assert.match(html, /<title>Block #1 · ThruputScan<\/title>/);
  assert.match(html, /<meta name="description" content="A block." \/>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/example.org\/block\/1" \/>/);
  assert.match(html, /<link rel="alternate" type="application\/json" href="\/api\/block\/1" \/>/);
  assert.match(html, /<div id="root"><main class="ssr"><h1>Block #1<\/h1><\/main><\/div>/);
});

test("render escapes text from the chain", () => {
  const html = render(shell, { status: 200, title: `<script>x</script>`, description: `"quoted"`, body: "" }, "https://example.org", "/");
  assert.ok(!html.includes("<script>x</script>"));
  assert.match(html, /content="&#34;quoted&#34;"/);
  assert.equal(esc(`<a href="x">&'`), "&#60;a href=&#34;x&#34;&#62;&#38;&#39;");
});

test("render without a page returns the shell unchanged", () => {
  assert.equal(render(shell, null, "https://example.org", "/"), shell);
});

test("llms.txt and robots.txt", () => {
  const t = llmsTxt(null, "https://example.org");
  assert.match(t, /^# ThruputScan/);
  assert.match(t, /https:\/\/example.org\/tx\/<hash>/);
  assert.match(t, /GET \/api\/tx\/<hash>/);
  assert.match(ROBOTS, /Allow: \//);
  assert.match(ROBOTS, /\/llms.txt/);
});
