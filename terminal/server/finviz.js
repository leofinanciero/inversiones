import { setTimeout as wait } from "node:timers/promises";
const clean = (s) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .trim();
function amount(s = "") {
  const m = s.replaceAll(",", "").match(/^([-+]?\d+(?:\.\d+)?)([TBMK%]?)$/);
  if (m)
    return (
      Number(m[1]) * { "": 1, T: 1e12, B: 1e9, M: 1e6, K: 1e3, "%": 0.01 }[m[2]]
    );
}
export function parseFinviz(html, s) {
  const title = clean(html.match(/<title>(.*?)<\/title>/i)?.[1] || "");
  if (!title.startsWith(s + " - ")) throw Error("Finviz ticker");
  const entries = {};
  for (const m of html.matchAll(
    /<div class="snapshot-td-label">([\s\S]*?)<\/div>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g,
  )) {
    entries[clean(m[1])] = clean(m[2]);
  }
  const v = (k) => amount(entries[k]);
  const pct = (k) =>
    entries[k]?.endsWith("%") ? parseFloat(entries[k]) : undefined;
  const info = {
    PERatio: v("P/E"),
    ForwardPE: v("Forward P/E"),
    PriceToBookRatio: v("P/B"),
    EVToEBITDA: v("EV/EBITDA"),
    MarketCapitalization: v("Market Cap"),
    DividendYield: amount(entries["Dividend TTM"]?.match(/([\d.]+%)/)?.[1]),
    rev1: pct("Sales Y/Y TTM"),
    eps1: pct("EPS Y/Y TTM"),
    rev0: pct("Sales Q/Q"),
    eps0: pct("EPS Q/Q"),
    ProfitMargin: v("Profit Margin"),
    ReturnOnEquityTTM: v("ROE"),
  };
  const picks = {
    G: v("ROIC"),
    I: v("ROE"),
    J: v("Gross Margin"),
    V: v("P/E"),
    W: v("PEG"),
    enterprise: v("Enterprise Value"),
    target: v("Target Price"),
  };
  return {
    company: title.slice(s.length + 3).replace(/ Stock Price and Quote$/, ""),
    description: clean(
      html.match(/class="quote_profile-bio">([\s\S]*?)<\/div>/)?.[1] || "",
    ).slice(0, 2400),
    info,
    picks: Object.fromEntries(
      Object.entries(picks).filter(([, x]) => Number.isFinite(x)),
    ),
    cap: v("Market Cap"),
    shares: v("Shs Outstand"),
  };
}
const active = new Map();
let next = 0,
  blocked = 0;
export function finviz(s) {
  if (active.has(s)) return active.get(s);
  const start = Math.max(Date.now(), next);
  if (
    blocked > Date.now() ||
    start > Date.now() + 10000 ||
    !/^[A-Z0-9.-]+$/.test(s)
  )
    return Promise.resolve(null);
  next = start + 1500;
  const job = wait(Math.max(0, start - Date.now()))
    .then(async () => {
      if (blocked > Date.now()) return null;
      const r = await fetch(
        "https://finviz.com/quote.ashx?t=" + encodeURIComponent(s),
        { signal: AbortSignal.timeout(9000), cache: "no-store" },
      );
      if ([403, 429].includes(r.status))
        blocked =
          Date.now() +
          Math.max(300000, Number(r.headers.get("retry-after")) * 1000 || 0);
      return r.ok ? parseFinviz(await r.text(), s) : null;
    })
    .catch(() => null)
    .finally(() => active.delete(s));
  active.set(s, job);
  return job;
}
