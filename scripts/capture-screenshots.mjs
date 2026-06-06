#!/usr/bin/env node
/**
 * Regenerate docs/images/*.png
 * Prereq: feed-web running on http://localhost:3001
 *         cd feed-web && npm install playwright
 */
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "feed-web", "package.json"));
const { chromium } = require("playwright");

const outDir = path.join(root, "docs", "images");
const base = process.env.FEED_APP_URL || "http://localhost:3001";

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(outDir, "feed.png") });

await page.goto(`${base}/admin/live?thread=sample`, { waitUntil: "domcontentloaded" });
await page.getByText("LANGGRAPH PIPELINE").waitFor({ timeout: 15000 });
await page.waitForTimeout(2000);
await page.screenshot({
  path: path.join(outDir, "agent-explorer.png"),
  fullPage: true,
});

await browser.close();
console.log("Wrote docs/images/feed.png and docs/images/agent-explorer.png");
