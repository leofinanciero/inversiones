import { marketSnapshot, quotePartial } from "./yahoo.js";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
export function readPartial(symbol) {
  try {
    return JSON.parse(
      readFileSync(".pulso/partial-" + symbol + ".json", "utf8"),
    );
  } catch {
    return null;
  }
}
export async function partial(symbol) {
  const old = readPartial(symbol);
  if (old && Date.now() - old.at < 86400000) return old;
  try {
    const snapshot = await marketSnapshot(symbol, true).catch(() =>
      quotePartial(symbol),
    );
    const row = {
      table: snapshot.table,
      picks: snapshot.picks,
      cap: snapshot.cap,
      shares: snapshot.shares,
      at: Date.now(),
      partial: true,
    };
    const file = ".pulso/partial-" + symbol + ".json";
    writeFileSync(file + ".tmp", JSON.stringify(row));
    renameSync(file + ".tmp", file);
    return row;
  } catch {
    return old ? { ...old, stale: true } : null;
  }
}
