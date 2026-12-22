import { XMLParser } from "fast-xml-parser";
const xml = new XMLParser({ parseTagValue: false, htmlEntities: true });
const marketCache = new Map();
export const outlets = {
  TradingView: "tradingview.com",
  Finviz: "finviz.com",
  MarketScreener: "marketscreener.com",
};
export async function headlines(s, get) {
  const search = encodeURIComponent(s);
  const term = s.endsWith("=X")
    ? s.slice(0, -2) + " forex"
    : s.endsWith("-USD")
      ? s.split("-")[0] + " crypto"
      : s;
  async function rss(url, publisher, via = false) {
    const body = await (await get(url)).text();
    if (/<!DOCTYPE|<!ENTITY/i.test(body)) throw Error("XML");
    const channel = xml.parse(body).rss?.channel;
    if (!channel) throw Error("Sin RSS");
    return [channel.item || []].flat().map((n) => ({
      title:
        typeof n.title === "string"
          ? n.title.replace(" - " + n.source, "").trim()
          : "",
      publisher: typeof n.source === "string" ? n.source : publisher,
      url: n.link,
      time: Date.parse(n.pubDate),
      via: via ? "Google Noticias" : undefined,
    }));
  }
  const globalFeed = (name, url) => {
    if (marketCache.get(name)?.until > Date.now())
      return marketCache.get(name).value;
    const value = rss(url, name);
    marketCache.set(name, { value, until: Date.now() + 60000 });
    return value;
  };
  const google = (query, locale) =>
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(query) +
    "&" +
    locale;
  const jobs = {
    "Yahoo Finance": async () => {
      const data = await (
        await get(
          "https://query1.finance.yahoo.com/v1/finance/search?q=" +
            search +
            "&quotesCount=0&newsCount=15",
        )
      ).json();
      return data.news.map((n) => ({
        title: n.title,
        url: n.link,
        publisher: n.publisher,
        time: n.providerPublishTime * 1000,
      }));
    },
    "Google Noticias": () =>
      rss(
        google(
          term + (s === term ? " acciones" : "") + " when:3d",
          "hl=es-419&gl=MX&ceid=MX:es-419",
        ),
        "Google Noticias",
      ),
    ...Object.fromEntries(
      Object.entries(outlets).map(([name, domain]) => [
        name,
        () =>
          rss(
            google(
              term + " site:" + domain + " when:7d",
              "hl=en-US&gl=US&ceid=US:en",
            ),
            name,
            true,
          ),
      ]),
    ),
    ...(/^[A-Z][A-Z0-9.-]*$/.test(s)
      ? {
          "Seeking Alpha": () =>
            rss(
              "https://seekingalpha.com/api/sa/combined/" + search + ".xml",
              "Seeking Alpha",
            ),
        }
      : {}),
    CNBC: () =>
      globalFeed(
        "CNBC",
        "https://www.cnbc.com/id/100003114/device/rss/rss.html",
      ),
    MarketWatch: () =>
      globalFeed(
        "MarketWatch",
        "https://feeds.content.dowjones.io/public/rss/mw_topstories",
      ),
  };
  const names = Object.keys(jobs);
  const feeds = await Promise.allSettled(Object.values(jobs).map((fn) => fn()));
  const items = [],
    failed = [],
    known = new Set();
  for (const [i, result] of feeds.entries()) {
    const feed = names[i];
    if (result.status === "rejected") {
      failed.push(feed);
      continue;
    }
    const market = ["CNBC", "MarketWatch"].includes(feed);
    const valid = result.value.filter(
      (n) =>
        typeof n.title === "string" &&
        n.title &&
        typeof n.url === "string" &&
        n.url.startsWith("https://") &&
        n.time <= Date.now() + 60000 &&
        n.time > Date.now() - 7 * 86400000 &&
        !(
          / - (Quote|Stock Price|Revenue Breakdown)|Stock Price and Quote|Revenue Breakdown/i.test(
            n.title,
          ) && feed === "Finviz"
        ),
    );
    for (const n of valid.sort((a, b) => b.time - a.time).slice(0, 12)) {
      const id = n.title.toLowerCase().replace(/[^\p{L}\d]/gu, "");
      if (known.has(id) || known.has(n.url)) continue;
      known.add(id);
      known.add(n.url);
      items.push({ ...n, feed, market });
    }
  }
  return {
    items: items.sort((a, b) => b.time - a.time),
    at: Date.now(),
    failed,
    sources: names,
  };
}
