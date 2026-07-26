import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

test("GitHub Pages 构建包含产品页面与后台求解器", async () => {
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  const assets = await readdir(new URL("../dist/assets/", import.meta.url));

  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /浮空气球解密工具/);
  assert.match(html, /\/vector-balance-puzzle\/assets\//);
  assert.ok(assets.some((file) => /^solver\.worker-.*\.js$/.test(file)));
  assert.doesNotMatch(html, /chatgpt-team\.site|openai|cloudflare/i);
});
