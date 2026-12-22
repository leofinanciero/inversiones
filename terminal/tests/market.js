import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../server/fundamentals.js";
import { headlines } from "../server/news.js";
test("Fundamentales distingue ceros de campos ausentes", () => {
  const r = summarize(
    { DividendYield: 0, eps0: -4, rev0: null, calendar: "2000-01-01" },
    Date.now(),
  );
  assert.equal(r.count, 2);
  assert.equal(r.sources.eps0, "Yahoo Finance");
  assert.equal(r.o.calendar, undefined);
});
test("Noticias sin duplicados y sin enlaces inseguros", async () => {
  const news = await headlines("AAPL", async (url) =>
    !url.includes("yahoo.com")
      ? new Response(
          "<rss><channel><item><title>Prueba</title><link>https://example.org</link><pubDate>" +
            new Date().toUTCString() +
            "</pubDate></item></channel></rss>",
        )
      : Response.json({
          news: [
            {
              title: "Prueba",
              link: "https://example.com",
              providerPublishTime: Date.now() / 1000,
            },
            {
              title: "Otro",
              link: "javascript:alert()",
              providerPublishTime: Date.now() / 1000,
            },
          ],
        }),
  );
  assert.equal(news.items.length, 1);
  assert.deepEqual(news.failed, []);
});
