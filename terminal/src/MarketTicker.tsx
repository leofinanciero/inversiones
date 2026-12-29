import LoadingNotice from "./LoadingNotice";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import {
  blueChips,
  economicIndicators,
  indices,
  otherMarkets,
  type Quote,
} from "./market-quotes";
import { locale, tr as t, usePreferences } from "./preferences";
import { backend } from "./pages.js";

const extraSymbols = otherMarkets.map((market) => market.symbols[0]);
const categories = {
  all: "Todos los mercados",
  indices: "Índices",
  extras: "Divisas y activos",
  economic: "Indicadores económicos",
  majors: "Acciones principales",
  volume: "Mayor volumen",
  gainers: "Mayores alzas",
  losers: "Mayores bajas",
} as const;
type Category = keyof typeof categories;
type Movers = Record<"volume" | "gainers" | "losers", string[]>;

export function MarketTicker() {
  usePreferences();
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [distance, setDistance] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState<Category>("all");
  const [movers, setMovers] = useState<Movers | null>(null);
  const [moversUnavailable, setMoversUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await fetch(backend + "/api/market-movers", {
          signal: controller.signal,
        });
        if (!response.ok) throw Error("Market screener unavailable");
        const { movers, quotes, partial } = (await response.json()) as {
          movers: Movers;
          quotes: Record<string, Quote> | null;
          partial: boolean;
        };
        if (controller.signal.aborted) return;
        if (quotes) setQuotes(quotes);
        setMovers((current) => {
          if (!partial || !current) return movers;
          return {
            volume: movers.volume.length ? movers.volume : current.volume,
            gainers: movers.gainers.length ? movers.gainers : current.gainers,
            losers: movers.losers.length ? movers.losers : current.losers,
          };
        });
        setMoversUnavailable(partial);
      } catch {
        if (!controller.signal.aborted) setMoversUnavailable(true);
      }
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const symbols =
    category === "all"
      ? [
          ...new Set([
            ...extraSymbols,
            ...indices,
            ...blueChips,
            ...economicIndicators,
            ...(movers
              ? [...movers.volume, ...movers.gainers, ...movers.losers]
              : []),
          ]),
        ]
      : category === "economic"
        ? economicIndicators
        : category === "extras"
          ? extraSymbols
          : category === "indices"
            ? indices
            : category === "majors"
              ? blueChips
              : (movers?.[category] ?? []);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(motion.matches);
    update();
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);

  const visibleQuotes = symbols.flatMap((symbol) =>
    quotes[symbol] ? [{ symbol, ...quotes[symbol] }] : [],
  );
  const hasQuotes = visibleQuotes.length > 0;
  useEffect(() => {
    const frame = viewport.current;
    const row = line.current;
    if (!frame || !row) return;
    const measure = () => {
      const width = row.offsetWidth;
      setDistance(width > frame.clientWidth ? width : 0);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(frame);
    measure();
    return () => observer.disconnect();
  }, [hasQuotes]);

  const number = new Intl.NumberFormat(locale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
  const percent = new Intl.NumberFormat(locale(), {
    style: "percent",
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  const economicValue = new Intl.NumberFormat(locale(), {
    notation: "compact",
    maximumFractionDigits: 2,
  });
  function renderQuotes(duplicate = false) {
    return visibleQuotes.map(
      ({ symbol, chartSymbol, label, name, price, currency, change }) => {
        const economic = symbol.startsWith("ECONOMICS:");
        return (
          <a
            className="market-quote"
            key={symbol}
            href={
              "https://www.tradingview.com/chart/?" +
              new URLSearchParams({ symbol: chartSymbol })
            }
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={duplicate ? -1 : undefined}
            title={name}
          >
            <strong>{label}</strong>
            <span>
              {economic
                ? economicValue.format(price) + "%"
                : number.format(price)}
              {currency && <small>{currency}</small>}
            </span>
            {!economic && change !== null && (
              <span
                className={
                  change > 0
                    ? "market-up"
                    : change < 0
                      ? "market-down"
                      : undefined
                }
              >
                {percent.format(change / 100)}
              </span>
            )}
          </a>
        );
      },
    );
  }

  return (
    <section
      className="market-ticker"
      aria-label={t("Cotizaciones bursátiles")}
    >
      {!reduced && (
        <button
          type="button"
          className="market-motion"
          onClick={() => setPaused(!paused)}
          aria-label={
            paused ? t("Reanudar cotizaciones") : t("Pausar cotizaciones")
          }
          title={paused ? t("Reanudar cotizaciones") : t("Pausar cotizaciones")}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      )}
      <select
        className="market-category"
        value={category}
        aria-label={t("Categoría bursátil")}
        onChange={(event) => setCategory(event.target.value as Category)}
      >
        {(Object.keys(categories) as Category[]).map((key) => (
          <option key={key} value={key}>
            {t(categories[key])}
          </option>
        ))}
      </select>
      <div
        ref={viewport}
        className="market-feed"
        data-scroll={paused || reduced ? "manual" : undefined}
      >
        {hasQuotes ? (
          <div
            className="market-track"
            data-moving={distance && !reduced ? "true" : undefined}
            data-paused={paused ? "true" : undefined}
            style={
              {
                "--market-distance": distance + "px",
                "--market-duration": Math.max(8, distance / 32) + "s",
              } as CSSProperties
            }
          >
            <div className="market-line" ref={line}>
              {renderQuotes()}
            </div>
            {distance > 0 && !reduced && (
              <div className="market-line" aria-hidden="true">
                {renderQuotes(true)}
              </div>
            )}
          </div>
        ) : (
          <span>
            {!movers && !moversUnavailable
              ? <LoadingNotice label="Cargando cotizaciones" />
              : moversUnavailable
                ? t("Cotizaciones no disponibles")
                : t("Sin cotizaciones en esta categoría")}
          </span>
        )}
      </div>
      <a
        className="market-credit"
        href="https://www.tradingview.com/markets/"
        target="_blank"
        rel="noopener noreferrer"
        title="TradingView"
      >
        TV
      </a>
    </section>
  );
}
