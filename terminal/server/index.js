import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { WebSocketServer } from "ws";
import { createServer as vite } from "vite";
if (existsSync(".env")) process.loadEnvFile();
const cache = new Map(),
  frames = {
    "1m": ["1m", "5d"],
    "5m": ["5m", "1mo"],
    "15m": ["15m", "1mo"],
    "1h": ["1h", "2y"],
    "4h": ["1h", "2y"],
    "1D": ["1d", "10y"],
    scan: ["1d", "2y"],
    "1W": ["1wk", "10y"],
  };
function memo(k, ttl, fn) {
  if (cache.get(k)?.until > Date.now()) return cache.get(k).value;
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  const value = fn();
  cache.set(k, { value, until: Date.now() + ttl });
  return value;
}
async function get(url) {
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(6500),
  });
  if (!r.ok) throw Error(String(r.status));
  return r;
}
function parse(json, t) {
  const r = json.chart.result[0],
    q = r.indicators.quote[0],
    bars = [];
  let group;
  r.timestamp.forEach((time, i) => {
    const [open, high, low, close, volume] = [
      "open",
      "high",
      "low",
      "close",
      "volume",
    ].map((k) => q[k]?.[i]);
    if (
      ![open, high, low, close].every(Number.isFinite) ||
      time <= bars.at(-1)?.time
    )
      return;
    const key = Math.floor(time / 14400),
      b = bars.at(-1);
    if (t === "4h" && key === group) {
      b.high = Math.max(b.high, high);
      b.low = Math.min(b.low, low);
      b.close = close;
      b.volume += volume || 0;
    } else bars.push({ time, open, high, low, close, volume: volume || 0 });
    group = key;
  });
  if (bars.length < 2) throw Error();
  return {
    bars,
    marketTime: r.meta.regularMarketTime,
    currency: r.meta.currency,
    name: r.meta.shortName,
    type: r.meta.instrumentType,
    t,
  };
}
function market(s, t) {
  return memo(s + ":" + t, 19500, async () => {
    const [interval, range] = frames[t];
    try {
      return {
        ...parse(
          await (
            await get(
              "https://query1.finance.yahoo.com/v8/finance/chart/" +
                encodeURIComponent(s) +
                "?interval=" +
                interval +
                "&range=" +
                range,
            )
          ).json(),
          t,
        ),
        at: Date.now(),
      };
    } catch {
      try {
        return {
          ...parse(JSON.parse(readFileSync("data/" + s + ".json")), "1D"),
          demo: true,
        };
      } catch {
        return {
          error: "Sin datos disponibles. Revisa el símbolo o la conexión.",
        };
      }
    }
  });
}
import { fundamentals } from "./fundamentals.js";

import { headlines } from "./news.js";
import { mkdirSync } from "node:fs";
mkdirSync(".pulso", { recursive: true });
import { monitor } from "./monitor.js";
import { scanner } from "./scanner.js";
const allPicks = JSON.parse(readFileSync("data/picks.json", "utf8"));
const radar = scanner(
  allPicks,
  get,
  (s) => market(s, "scan"),
  (s) => api("/api/monitor", s),
);
async function api(path, s) {
  if (path === "/api/radar") return radar.snapshot();
  if (path === "/api/picks")
    return memo("picks", 3600000, () =>
      JSON.parse(readFileSync("data/picks.json", "utf8")),
    );
  if (path === "/api/monitor")
    return memo("monitor:" + s, 60000, () => monitor(s, market));
  if (path === "/api/news")
    return memo("news:" + s, 29000, () => headlines(s, get));
  if (path === "/api/info" || path === "/api/cached") {
    const meta = await market(s, "1D");
    if (meta.type !== "EQUITY")
      return {
        error:
          meta.error || "Informes corporativos disponibles solo para acciones.",
      };
    return memo("fundamentals:" + s, 300000, () => fundamentals(s));
  }
  const d = await market(s, "1D");
  return { ...d, bars: d.bars?.slice(-740) };
}
const valid = (s) => /^[A-Z0-9^][A-Z0-9.^=-]{0,19}$/.test(s);
const app = await vite({
  configLoader: "native",
  server: {
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.pulso/**"],
    },
    middlewareMode: true,
    hmr: false,
  },
  appType: "spa",
});
const server = createServer(async (req, res) => {
  const u = new URL(req.url, "http://localhost"),
    s = u.searchParams.get("symbol");
  if (u.pathname.startsWith("/api/")) {
    res.setHeader("Content-Type", "application/json");
    return res.end(
      JSON.stringify(
        ["/api/picks", "/api/radar"].includes(u.pathname) || valid(s || "")
          ? await api(u.pathname, s).catch(() => ({
              error: "No se pudo recuperar el informe.",
            }))
          : { error: "Símbolo inválido" },
      ),
    );
  }
  app.middlewares(req, res);
});
new WebSocketServer({ server, path: "/prices", maxPayload: 512 }).on(
  "connection",
  (ws) => {
    let timer,
      version = 0;
    ws.on("message", (msg) => {
      const [s, t] = String(msg).split("|");
      if (!valid(s) || !Object.hasOwn(frames, t)) return;
      clearInterval(timer);
      const id = ++version;
      async function push() {
        const data = await market(s, t);
        if (id === version && ws.readyState === 1)
          ws.send(JSON.stringify(data));
      }
      push();
      timer = setInterval(push, 20000);
    });
    ws.on("close", () => clearInterval(timer));
  },
);
server.listen(5173, "127.0.0.1", () => {
  console.log("Pulso http://127.0.0.1:5173");
  radar.start();
});
