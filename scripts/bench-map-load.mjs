/**
 * Measure time from navigation start to MapLibre `load` (__belgorodMapLoadMs).
 * Usage: node scripts/bench-map-load.mjs [url] [runs]
 */
import { chromium } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:3000/";
const runs = Number(process.argv[3] || 5);

const browser = await chromium.launch({ headless: true });
const results = [];

for (let i = 0; i < runs; i++) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  await context.route("**/*", (route) => {
    // Bypass HTTP cache so first-visit is fair across runs.
    const headers = {
      ...route.request().headers(),
      "Cache-Control": "no-cache",
    };
    return route.continue({ headers });
  });
  const page = await context.newPage();
  const navStart = Date.now();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  const loadMs = await page.waitForFunction(
    () =>
      typeof window.__belgorodMapLoadMs === "number"
        ? window.__belgorodMapLoadMs
        : null,
    { timeout: 60000 },
  );
  const value = await loadMs.jsonValue();
  const wall = Date.now() - navStart;
  results.push({ loadMs: value, wallMs: wall });
  console.log(`run ${i + 1}: map-load=${Math.round(value)}ms wall=${wall}ms`);
  await context.close();
}

await browser.close();

const loads = results.map((r) => r.loadMs).sort((a, b) => a - b);
const median = loads[Math.floor(loads.length / 2)];
const mean = loads.reduce((a, b) => a + b, 0) / loads.length;
console.log(
  JSON.stringify(
    {
      url,
      runs,
      meanMs: Math.round(mean),
      medianMs: Math.round(median),
      minMs: Math.round(loads[0]),
      maxMs: Math.round(loads[loads.length - 1]),
      samples: results,
    },
    null,
    2,
  ),
);
