import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";
import { strict as assert } from "node:assert";
import { technical } from "./src/screen.js";
const remote = process.argv[2],
  origin = "https://leofinanciero.github.io";
const base = remote || "http://127.0.0.1:5197";
const child = remote
  ? null
  : spawn(process.execPath, ["server/index.js"], {
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: "5197",
        PUBLIC_ORIGIN: origin,
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
const get = async (p) => {
  const r = await fetch(base + p, {
    headers: { origin },
    signal: AbortSignal.timeout(90000),
  });
  assert.equal(r.status, 200, p);
  assert.equal(r.headers.get("access-control-allow-origin"), origin);
  return r.json();
};
try {
  if (child) await once(child.stdout, "data");
  console.log(await get("/health"));
  const rows = await get("/api/picks");
  assert.equal(new Set(rows.map((x) => x.D)).size, 1000);
  assert.equal((await fetch(base + "/.env")).status, 404);
  assert.equal(
    (
      await fetch(base + "/api/picks", {
        headers: { origin: "https://invalid.example" },
      })
    ).status,
    403,
  );
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/prices", { origin });
  await once(ws, "open");
  ws.send("AAPL|1D");
  const [raw] = await once(ws, "message", {
    signal: AbortSignal.timeout(25000),
  });
  ws.close();
  const chart = JSON.parse(raw);
  const news = await get("/api/news?symbol=AAPL");
  const radar = await get("/api/radar");
  console.log({
    bars: chart.bars?.length,
    signal: technical(chart).signal,
    news: news.items?.length,
    progress: radar.progress,
    ready: radar.ready,
  });
  if (process.env.FULL_SCAN) {
    for (let i = 0; i < 18; i++) {
      await new Promise((resolve) => setTimeout(resolve, 6000));
      const status = await get("/api/radar");
      console.log(status.progress, status.ready, status.retryAt || 0);
      if (status.progress >= 1000 || status.retryAt > Date.now()) break;
    }
  }
  assert.ok(chart.bars?.length && !chart.demo && news.items?.length);
} finally {
  child?.kill();
}
