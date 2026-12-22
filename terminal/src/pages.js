import reports from "./sec.json";
import { technical } from "./screen.js";
export const hosted = import.meta.env.VITE_PAGES === "1";
export const backend = hosted ? import.meta.env.VITE_BACKEND || "" : "";
export const pages =
  hosted && (!backend || location.pathname.endsWith("/simulador.html"));
export const stream = new URL("/prices", backend || location.origin);
stream.protocol = stream.protocol === "https:" ? "wss:" : "ws:";
const symbols = Object.keys(reports);
const rows = symbols.map((D) => ({
  D,
  C: reports[D].company,
  A: "Personalizado",
}));
const cache = new Map();
export function sample(symbol) {
  if (cache.has(symbol)) return cache.get(symbol);
  let seed = 1;
  for (const ch of symbol) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  let close = 20 + random() * 80;
  const bars = [];
  const end = Math.floor(Date.now() / 86400000) * 86400;
  for (let time = end - 3800 * 86400; time <= end; time += 86400) {
    if ([0, 6].includes(new Date(time * 1000).getUTCDay())) continue;
    const open = close;
    close *= 1.00035 + (random() - 0.5) * 0.041;
    bars.push({
      time,
      open,
      close,
      high: Math.max(open, close) * (1 + random() * 0.01),
      low: Math.min(open, close) * (1 - random() * 0.01),
      volume: Math.round(random() * 1e7),
    });
  }
  const chart = {
    bars,
    t: "1D",
    marketTime: bars.at(-1).time,
    at: Date.now(),
    currency: "USD",
    name: reports[symbol]?.company || symbol,
  };
  cache.set(symbol, chart);
  return chart;
}
let radar;
export async function request(url, options) {
  if (!pages) {
    const response = await fetch(backend + url, options);
    if (!response.ok) throw Error("Servidor no disponible");
    return response;
  }
  const u = new URL(url, location.href),
    s = u.searchParams.get("symbol");
  switch (u.pathname) {
    case "/api/picks":
      return Response.json(rows);
    case "/api/radar":
      radar ??= {
        cache: Object.fromEntries(
          symbols.map((k) => [
            k,
            { quote: technical(sample(k)), report: reports[k], at: Date.now() },
          ]),
        ),
        ready: rows.length,
        financial: rows.length,
        full: rows.length,
        progress: rows.length,
        attempted: rows.length,
      };
      return Response.json(radar);
    case "/api/chart":
      return Response.json(sample(s));
    case "/api/monitor":
      if (Object.hasOwn(reports, s))
        return Response.json({
          ...reports[s],
          sharesFromSEC: true,
          marketURL: "https://finance.yahoo.com/quote/" + encodeURIComponent(s),
        });
  }
  return Response.json({
    error:
      "Fuera de la muestra pública. Consulta la versión local para datos y noticias.",
    symbol: s,
    items: [],
  });
}
