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
export async function fundamentals(s) {
  const file = ".pulso/financials-" + s + ".json";
  let old;
  try {
    old = JSON.parse(readFileSync(file, "utf8"));
  } catch {}
  if (old && Date.now() - old.updated < 3600000)
    return summarize(old.o, old.updated);
  try {
    const result = summarize(await yahoo(s), Date.now());
    if (result.count) {
      writeFileSync(file + ".tmp", JSON.stringify(result));
      renameSync(file + ".tmp", file);
      return result;
    }
  } catch {}
  return old
    ? summarize(old.o, old.updated, true)
    : {
        error:
          "Sin respuesta de Yahoo Finance. Intenta de nuevo en unos minutos.",
      };
}
