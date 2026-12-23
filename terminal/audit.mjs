import { mergePick } from "./src/screen.js";
import { matches } from "./src/pickFilters.js";
import { suspended } from "./src/ticker.js";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const url =
  process.env.VITE_BACKEND || "https://pulso-leofinanciero.onrender.com";
const get = async (path) => {
  const r = await fetch(url + "/api/" + path, {
    signal: AbortSignal.timeout(90000),
  });
  assert.ok(r.ok);
  return r.json();
};
const rows = await get("picks");
assert.equal(new Set(rows.map((x) => x.D)).size, 1000);
const valid = Number.isFinite;
function audit(r) {
  const counts = {
    attempted: r.attempted,
    yahoo: r.yahoo,
    partialReports: r.partial,
    statements: r.financial,
    ready: r.ready,
    complete: 0,
    partialScore: 0,
    unrated: 0,
    stored: 0,
  };
  const coverage = {};
  for (const row of rows) {
    const { quote: q, report, failed } = r.cache[row.D] || {};
    const missing =
      suspended[row.D] ||
      failed ||
      !q?.checked ||
      Date.now() - q.checked > 900000 ||
      q.marketTime < Date.now() / 1000 - 345600;
    const a = mergePick(row, missing ? {} : q, report);
    const checks = [
      a.G >= 0.2,
      a.I >= 0.15 && a.O >= 0 && a.O <= 0.6,
      a.M >= 1,
      a.X > 0 && a.X <= 10,
      a.V > 0 && a.V <= 15,
      a.Y >= 0.04,
      a.ps > 0 && a.ps <= 2,
      a.AE >= 7,
      a.AF >= 3,
      a.AG <= -1.78,
    ];
    const n = a.criteria.filter((x) => x !== null).length;
    if (n) assert.equal(a.estimate, checks.filter(Boolean).length, row.D);
    if (n === 10) assert.equal(a.estimate, a.U + a.AD + a.AJ);
    if (n < 10 || a.outdated) assert.ok(!matches(a, { min: 1 }));
    if (a.outdated) counts.stored++;
    if (missing || !n || a.outdated) counts.unrated++;
    else if (n === 10) counts.complete++;
    else counts.partialScore++;
    for (const k of "G H I J K L M N O P V W X Y ps AE AF AG rsi hist atr vol stoch fast slow ema50 ema200".split(
      " ",
    ))
      if (valid(a[k])) coverage[k] = (coverage[k] || 0) + 1;
    if (valid(a.rsi)) assert.ok(a.rsi >= 0 && a.rsi <= 100);
    if (valid(a.AE)) assert.ok(a.AE >= 0 && a.AE <= 9);
    if (valid(a.stoch)) assert.ok(a.stoch >= 0 && a.stoch <= 100.00001);
  }
  console.log(new Date().toISOString(), JSON.stringify(counts));
  if (r.attempted === 1000 || !process.argv.includes("--wait"))
    console.log(coverage);
}
for (let i = 0; i < 40; i++) {
  const r = await get("radar");
  audit(r);
  if (r.attempted === 1000 || !process.argv.includes("--wait")) break;
  await sleep(Math.min(90000, Math.max(15000, (1000 - r.attempted) * 1400)));
}
