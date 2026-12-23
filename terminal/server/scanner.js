import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { partial, readPartial } from "./partial.js";
import { ticker } from "../src/ticker.js";
import { technical } from "../src/screen.js";

export function fromSpark(response, now = Date.now()) {
  const meta = response.meta,
    closes = response.indicators.quote[0].close;
  const bars = response.timestamp
    .map((time, i) => ({ time, close: closes[i] }))
    .filter((x) => Number.isFinite(x.close) && x.close > 0);
  if (bars.length < 2) throw Error("Serie insuficiente");
  // Only close-based indicators can be computed from Spark.
  const q = technical({
    bars,
    marketTime: meta.regularMarketTime,
    at: now,
    closeOnly: true,
  });
  delete q.vol;
  delete q.stoch;
  delete q.atr;
  return q;
}
export function compactReport(r) {
  if (!r?.ttm) return null;
  const { ttm, annual, picks, stale, quoteStale } = r;
  const { shares, cap, roe, grossMargin, free, net, operating } = ttm.values;
  return {
    picks,
    source: r.source,
    company: r.company,
    dates: r.dates
      ? { sales: r.dates.sales, assets: r.dates.assets }
      : undefined,
    fx: r.fx,
    secSupplement: r.secSupplement,
    at: r.at,
    stale,
    quoteStale,
    annual: { url: annual.url, end: annual.end },
    ttm: {
      url: ttm.url,
      end: ttm.end,
      values: {
        shares,
        cap,
        roe,
        grossMargin,
        free,
        net,
        operating,
        ...Object.fromEntries(
          [
            "sales",
            "equity",
            "ebit",
            "debt",
            "cashBalance",
            "operatingRevenue",
          ].map((k) => [k, ttm.values[k]]),
        ),
      },
    },
  };
}
export function scanner(rows, get, loadFull, loadReport) {
  const path = ".pulso/scanner.json";
  const symbols = rows.map((a) => ticker(a.D));
  const names = new Map(symbols.map((s, i) => [s, rows[i].D]));
  let cache = {};
  try {
    cache = JSON.parse(readFileSync(path, "utf8"));
  } catch {}
  for (const s of symbols) {
    const state = cache[names.get(s)];
    if (!state || state.report?.ttm) continue;
    const patch = readPartial(s);
    if (patch) {
      state.report = patch;
      state.reportAt = patch.at;
    }
  }
  let progress = 0,
    cycles = 0,
    changed = false,
    retryAt = 0;
  const update = (s, patch) => {
    const k = names.get(s);
    if (!k) return;
    cache[k] = { ...cache[k], ...patch };
    changed = true;
  };
  const save = () => {
    if (!changed) return;
    try {
      writeFileSync(path + ".tmp", JSON.stringify(cache));
      renameSync(path + ".tmp", path);
      changed = false;
    } catch {
      console.warn("No se pudo guardar la caché del radar.");
    }
  };
  async function batches() {
    while (true) {
      progress = 0;
      const start = Date.now();
      for (let i = 0; i < symbols.length; i += 20) {
        const list = symbols.slice(i, i + 20);
        try {
          const res = await get(
            "https://query1.finance.yahoo.com/v7/finance/spark?symbols=" +
              list.join(",") +
              "&interval=1d&range=2y",
          );
          const items = (await res.json()).spark.result;
          if (!Array.isArray(items)) throw Error("Yahoo");
          const received = new Set();
          for (const item of items) {
            const s = item.symbol;
            if (!list.includes(s)) continue;
            try {
              const q = fromSpark(item.response[0]);
              const old = cache[names.get(s)] || {};
              update(s, {
                quote: {
                  ...(old.quote?.marketTime === q.marketTime ? old.quote : {}),
                  ...q,
                },
                failed: false,
              });
              received.add(s);
            } catch {}
          }
          for (const s of list)
            if (!received.has(s)) {
              const full = await loadFull(s).catch(() => null);
              if (full?.bars?.length && !full.demo)
                update(s, {
                  quote: technical(full),
                  fullAt: Date.now(),
                  failed: false,
                });
              else update(s, { failed: true });
            }
          retryAt = 0;
        } catch (e) {
          if (["429", "403"].includes(e.message)) {
            retryAt = Date.now() + 300000;
            await sleep(300000);
          }
          for (const s of list) update(s, { failed: true });
        }
        progress += list.length;
        await sleep(1000);
      }
      cycles++;
      save();
      await sleep(Math.max(5000, 180000 - (Date.now() - start)));
    }
  }
  async function fundamentals() {
    while (true) {
      const ordered = [...symbols].sort(
        (a, b) =>
          (cache[names.get(a)]?.reportAttempt || 0) -
          (cache[names.get(b)]?.reportAttempt || 0),
      );
      const work = async () => {
        while (ordered.length) {
          const s = ordered.shift(),
            prev = cache[names.get(s)] || {};
          if (
            Date.now() - (prev.reportAttempt || 0) <
            (prev.report?.ttm && !prev.report.stale ? 86400000 : 3600000)
          )
            continue;
          try {
            const report =
              compactReport(await loadReport(s)) || (await partial(s));
            const preserve =
              prev.report?.ttm &&
              (!report?.ttm || prev.report.ttm.end > report.ttm.end);
            update(s, {
              reportAttempt: Date.now(),
              reportFailed: !report || !!preserve,
              ...(preserve
                ? { report: { ...prev.report, stale: true } }
                : report
                  ? { report, reportAt: report.at || Date.now() }
                  : {}),
            });
          } catch {
            update(s, { reportAttempt: Date.now(), reportFailed: true });
          }
          await sleep(2500);
        }
      };
      await Promise.all([work(), work(), work()]);
      await sleep(60000);
    }
  }
  async function enrich() {
    while (true) {
      const ordered = [...symbols].sort(
        (a, b) =>
          (cache[names.get(a)]?.attempt || 0) -
          (cache[names.get(b)]?.attempt || 0),
      );
      for (const s of ordered) {
        const k = names.get(s),
          prev = cache[k] || {};
        if (Date.now() - (prev.attempt || 0) < 1800000) continue;
        if (retryAt > Date.now()) await sleep(retryAt - Date.now());
        try {
          const bars = await loadFull(s);
          if (bars?.bars?.length && !bars.demo)
            update(s, {
              quote: technical(bars),
              fullAt: Date.now(),
              failed: false,
            });
        } catch {}
        update(s, { attempt: Date.now() });
        await sleep(1500);
      }
      await sleep(30000);
    }
  }
  return {
    start() {
      setInterval(save, 15000).unref();
      void batches();
      void enrich();
      void fundamentals();
    },
    snapshot() {
      const entries = Object.values(cache);
      return {
        cache,
        progress,
        cycles,
        retryAt,
        total: symbols.length,
        ready: entries.filter(
          (x) =>
            x.quote?.checked > Date.now() - 900000 &&
            x.quote?.marketTime > Date.now() / 1000 - 4 * 86400 &&
            !x.failed,
        ).length,
        full: entries.filter((x) => x.fullAt > Date.now() - 86400000).length,
        partial: entries.filter(
          (x) => x.report?.partial && x.reportAt > Date.now() - 86400000,
        ).length,
        foreign: entries.filter((x) => x.report?.fx).length,
        supplemented: entries.filter((x) => x.report?.secSupplement).length,
        yahoo: entries.filter(
          (x) =>
            x.report?.source === "Yahoo Finance" &&
            !x.report.stale &&
            x.reportAt > Date.now() - 86400000,
        ).length,
        financial: entries.filter(
          (x) =>
            x.report?.ttm &&
            !x.report.stale &&
            x.reportAt > Date.now() - 86400000,
        ).length,
        attempted: entries.filter(
          (x) => x.reportAttempt > Date.now() - 86400000,
        ).length,
      };
    },
  };
}
