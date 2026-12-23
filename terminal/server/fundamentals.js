import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { fallback as yahoo } from "./yahoo.js";
const metrics = [
  "PERatio",
  "ForwardPE",
  "PriceToBookRatio",
  "EVToEBITDA",
  "DividendYield",
  "MarketCapitalization",
  "rev0",
  "rev1",
  "eps0",
  "eps1",
  "calendar",
];
export function summarize(o, updated, stale = false) {
  const fields = { ...o };
  if (fields.calendar < new Date().toISOString().slice(0, 10))
    delete fields.calendar;
  const keys = metrics.filter((k) =>
    k === "calendar"
      ? /^\d{4}-\d{2}-\d{2}$/.test(fields[k])
      : Number.isFinite(fields[k]),
  );
  return {
    o: fields,
    rev: [fields.rev0, fields.rev1],
    eps: [fields.eps0, fields.eps1],
    updated,
    stale,
    count: keys.length,
    sources: Object.fromEntries(keys.map((k) => [k, "Yahoo Finance"])),
    error: keys.length ? "" : "Sin fundamentales publicados para este activo.",
  };
}
import { finviz } from "./finviz.js";
import { series } from "./series.js";
const active = new Map();
export function fundamentals(s) {
  const ticker = s.replaceAll(".", "-");
  if (!active.has(ticker))
    active.set(
      ticker,
      load(ticker).finally(() => active.delete(ticker)),
    );
  return active.get(ticker);
}
export function combine(stats, f, data, old) {
  const fields = {},
    sources = {};
  const add = (o, source) => {
    for (const [k, v] of Object.entries(o || {})) {
      if (
        fields[k] != null ||
        !(
          Number.isFinite(v) ||
          (k === "calendar" && /^\d{4}-\d{2}-\d{2}$/.test(v))
        )
      )
        continue;
      fields[k] = v;
      sources[k] = source;
    }
  };
  if (!data?.stale)
    for (const [k, v] of Object.entries(data?.growth || {}))
      add(
        { [k]: v },
        "Yahoo Finance · TTM " + data.dates[k === "rev1" ? "sales" : "eps"],
      );
  add(stats, "Yahoo Finance");
  add(f?.info, "Finviz");
  const fresh = Object.keys(fields).length;
  if (data?.stale)
    add(data.growth, "Yahoo Finance · TTM · " + data.latest.end + " · caché");
  if (old?.version === 2)
    for (const [k, v] of Object.entries(old.o)) {
      const source = old.sources[k] || "—";
      add(
        { [k]: v },
        source.includes("caché")
          ? source
          : source +
              " · caché " +
              new Date(old.updated).toISOString().slice(0, 10),
      );
    }
  const result = summarize(
    fields,
    fresh ? Date.now() : old?.updated || data?.at,
    !fresh,
  );
  return { ...result, sources, version: 2 };
}
async function load(s) {
  const file = ".pulso/financials-" + s + ".json";
  let old;
  try {
    old = JSON.parse(readFileSync(file, "utf8"));
  } catch {}
  const [stats, f, data] = await Promise.all([
    yahoo(s).catch(() => null),
    finviz(s),
    series(s, true),
  ]);
  const result = combine(stats, f, data, old);
  if (result.count && !result.stale) {
    try {
      writeFileSync(file + ".tmp", JSON.stringify(result));
      renameSync(file + ".tmp", file);
    } catch {}
  }
  return result;
}
