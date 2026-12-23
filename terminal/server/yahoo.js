function summary(html, s) {
  for (const m of html.matchAll(
    /<script [^>]*quoteSummary\/[^>]*>(.*?)<\/script>/gs,
  )) {
    const a = JSON.parse(JSON.parse(m[1]).body).quoteSummary.result?.[0];
    if (a?.price?.symbol === s) return a;
  }
  throw Error("Sin resumen");
}
import { get as httpsGet } from "node:https";
function get(url) {
  return new Promise((resolve, reject) => {
    httpsGet(
      url,
      {
        headers: { "User-Agent": "Mozilla/5.0", "Accept-Encoding": "identity" },
        maxHeaderSize: 131072,
        signal: AbortSignal.timeout(12000),
      },
      (r) => {
        if (r.statusCode !== 200) {
          r.resume();
          reject(Error("Yahoo"));
          return;
        }
        let html = "";
        r.setEncoding("utf8");
        r.on("error", reject);
        r.on("data", (text) => {
          html += text;
          if (html.length > 6000000) r.destroy(Error("Tamaño"));
        });
        r.on("end", () => resolve({ text: () => html }));
      },
    ).on("error", reject);
  });
}
export async function fallback(s) {
  const page = async (path) =>
    (
      await get(
        "https://finance.yahoo.com/quote/" +
          encodeURIComponent(s) +
          "/" +
          path +
          "/",
      )
    ).text();
  const result = {};
  {
    const a = summary(await page("key-statistics"), s),
      d = a.summaryDetail,
      k = a.defaultKeyStatistics;
    const raw = (v) => (Number.isFinite(v?.raw) ? v.raw : null);
    Object.assign(result, {
      ProfitMargin: raw(a.financialData?.profitMargins),
      ReturnOnEquityTTM: raw(a.financialData?.returnOnEquity),
      PERatio: raw(d.trailingPE),
      ForwardPE: raw(d.forwardPE),
      PriceToBookRatio: raw(k.priceToBook),
      EVToEBITDA: raw(k.enterpriseToEbitda),
      DividendYield: raw(d.dividendYield),
      MarketCapitalization: raw(d.marketCap),
      calendar: a.calendarEvents?.earnings?.earningsDate?.[0]?.fmt,
      rev0:
        raw(a.financialData?.revenueGrowth) == null
          ? null
          : raw(a.financialData.revenueGrowth) * 100,
      eps0:
        raw(a.financialData?.earningsGrowth) == null
          ? null
          : raw(a.financialData.earningsGrowth) * 100,
    });
  }
  return result;
}

export async function marketSnapshot(s, allowPartial = false) {
  const html = await (
    await get(
      "https://finance.yahoo.com/quote/" +
        encodeURIComponent(s) +
        "/key-statistics/",
    )
  ).text();
  let a;
  try {
    a = summary(html, s);
  } catch (e) {
    if (allowPartial) return publicTable(html, s);
    throw e;
  }
  const cap = a.summaryDetail?.marketCap?.raw,
    shares = a.defaultKeyStatistics?.sharesOutstanding?.raw;
  if (a.price.currency !== "USD" || !Number.isFinite(cap) || cap <= 0)
    throw Error("Sin capitalización en USD");
  return {
    company: a.price.longName || a.price.shortName,
    description:
      a.assetProfile?.longBusinessSummary ||
      a.summaryProfile?.longBusinessSummary,
    cap,
    shares: Number.isFinite(shares) && shares > 0 ? shares : null,
    picks: {
      I: a.financialData?.returnOnEquity?.raw,
      J: a.financialData?.grossMargins?.raw,
      V: a.summaryDetail?.trailingPE?.raw,
      P: a.defaultKeyStatistics?.beta?.raw,
      W:
        a.defaultKeyStatistics?.pegRatio?.raw ??
        a.defaultKeyStatistics?.trailingPegRatio?.raw,
      enterprise: a.defaultKeyStatistics?.enterpriseValue?.raw,
      target: a.financialData?.targetMeanPrice?.raw,
    },
    date: a.price.regularMarketTime,
  };
}

export function publicTable(html, s) {
  const title = html.match(/<title[^>]*>(.*?)<\/title>/)?.[1];
  if (!title?.includes("(" + s + ")")) throw Error("Sin identificación");
  const entries = new Map();
  for (const match of html.matchAll(/<tr[ >][\s\S]*?<\/tr>/g)) {
    const cells = [...match[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(
      (m) =>
        m[1]
          .replace(/<sup[^>]*>.*?<\/sup>/g, "")
          .replace(/<[^>]*>/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
    );
    if (cells.length < 2 || entries.has(cells[0])) continue;
    const value = cells[1]
      .replaceAll(",", "")
      .match(/^(-?\d+(?:\.\d+)?)([TBMK%]?)$/);
    if (value)
      entries.set(
        cells[0],
        Number(value[1]) *
          { "": 1, T: 1e12, B: 1e9, M: 1e6, K: 1e3, "%": 0.01 }[value[2]],
      );
  }
  const usd = /currency.{0,90}?\bUSD\b/i.test(
    html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
  );
  const picks = {
    I: entries.get("Return on Equity (ttm)"),
    V: entries.get("Trailing P/E"),
    P: entries.get("Beta (5Y Monthly)"),
    W:
      entries.get("PEG Ratio (current)") ??
      entries.get("PEG Ratio (5 yr expected)"),
    enterprise: usd ? entries.get("Enterprise Value") : undefined,
  };
  const cap = usd ? entries.get("Market Cap") : undefined;
  if (!Number.isFinite(cap) && !Object.values(picks).some(Number.isFinite))
    throw Error("Sin datos");
  return { cap, shares: entries.get("Shares Outstanding"), picks, table: true };
}

export async function quotePartial(symbol) {
  for (const path of ["", "financials/"]) {
    try {
      const html = await (
        await get(
          "https://finance.yahoo.com/quote/" +
            encodeURIComponent(symbol) +
            "/" +
            path,
        )
      ).text();
      const a = summary(html, symbol);
      if (a.price.currency !== "USD") continue;
      const picks = {
        V: a.summaryDetail?.trailingPE?.raw,
        P: a.summaryDetail?.beta?.raw,
        I: a.financialData?.returnOnEquity?.raw,
        J: a.financialData?.grossMargins?.raw,
      };
      const cap = a.price.marketCap?.raw ?? a.summaryDetail?.marketCap?.raw;
      if (Number.isFinite(cap) || Object.values(picks).some(Number.isFinite))
        return { cap, picks };
    } catch {}
  }
  throw Error("Sin métricas de cotización");
}

export async function companyProfile(s) {
  const html = (
    await get(
      "https://finance.yahoo.com/quote/" + encodeURIComponent(s) + "/profile/",
    )
  ).text();
  const info = summary(html, s);
  return (
    info.assetProfile?.longBusinessSummary ||
    info.summaryProfile?.longBusinessSummary
  );
}
