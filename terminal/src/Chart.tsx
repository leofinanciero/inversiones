import { usePreferences, locale, tr } from "./preferences";
import { windowFor } from "./view.js";
import { useEffect, useRef } from "react";
import { createChart, ColorType } from "lightweight-charts";
export const colors = {
  EMA9: "#51a6ff",
  EMA21: "#ffa755",
  EMA50: "#c38aff",
  EMA200: "#f39ad7",
  SMA: "#fff",
  Bollinger: "#6398d2",
  Base: "#88a5bd",
  Baja: "#6398d2",
  RSI: "#ae8aff",
  MACD: "#73aaff",
  Señal: "#ffb153",
  Estocástico: "#edd75a",
  D: "#ff9090",
  ATR: "#81d9e5",
  Volumen: "#8495aa",
};
const day = {
  EMA9: "#1765bc",
  EMA21: "#b95500",
  EMA50: "#753dc6",
  EMA200: "#b42d79",
  SMA: "#182235",
  Bollinger: "#336699",
  Base: "#48637b",
  Baja: "#336699",
  RSI: "#753dc6",
  MACD: "#164eb4",
  Señal: "#ad5300",
  Estocástico: "#926900",
  D: "#b62430",
  ATR: "#007485",
  Volumen: "#536581",
};
export const indicatorColor = (key: string, light: boolean) =>
  (light ? day : colors)[key];
export default function Chart({
  rows,
  period,
  onVisible,
  shown,
  p,
  lines,
  draw,
  onLine,
  onHover,
  fx,
  t,
}: any) {
  const prefs = usePreferences(),
    light = prefs.light;
  const el = useRef<HTMLDivElement>(null),
    range = useRef<any>(null);
  useEffect(() => {
    const chart = createChart(el.current!, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: light ? "#fff" : "#000" },
        textColor: light ? "#475569" : "#8391a8",
        fontFamily: getComputedStyle(document.documentElement).fontFamily,
        fontSize: Math.round((11 * prefs.size) / 14),
      },
      grid: {
        vertLines: { color: light ? "#e8edf3" : "#1b2432" },
        horzLines: { color: light ? "#e8edf3" : "#1e2735" },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.09, bottom: 0.3 },
      },
      timeScale: {
        minBarSpacing: 0.03,
        timeVisible: t !== "1D" && t !== "1W",
        borderColor: light ? "#cbd5e1" : "#263042",
        rightOffset: 6,
      },
      localization: { locale: locale() },
    });
    const up = light ? "#008262" : "#22d4a1",
      down = light ? "#d52c50" : "#ff6579";
    const cs = chart.addCandlestickSeries({
      upColor: up,
      downColor: down,
      wickUpColor: up,
      wickDownColor: down,
      borderVisible: false,
      priceFormat: {
        type: "price",
        precision: fx ? 5 : 2,
        minMove: fx ? 0.00001 : 0.01,
      },
    });
    cs.setData(rows.map((x) => ({ ...x })));
    const initial = windowFor(rows, period, el.current!.clientWidth);
    const dense =
      (range.current?.to - range.current?.from || initial.to - initial.from) >
      el.current!.clientWidth / 3;
    cs.setMarkers(
      rows
        .filter((x) => x.signal)
        .map((x) => ({
          time: x.time,
          position: x.signal > 0 ? "belowBar" : "aboveBar",
          shape: x.signal > 0 ? "arrowUp" : "arrowDown",
          color: x.signal > 0 ? up : down,
          size: dense ? 1.4 : 2,
          text: dense ? "" : tr(x.signal > 0 ? "Compra" : "Venta"),
        })),
    );
    for (const price of lines)
      cs.createPriceLine({
        price,
        color: light ? "#a86a00" : "#efd36f",
        lineWidth: 2,
        lineStyle: 2,
        axisLabelVisible: true,
      });
    if (shown.includes("Volumen")) {
      const vol = chart.addHistogramSeries({
        priceScaleId: "vol",
        lastValueVisible: false,
        priceLineVisible: false,
      });
      vol
        .priceScale()
        .applyOptions({ scaleMargins: { top: 0.74, bottom: 0.04 } });
      vol.setData(
        rows.map((x) => ({
          value: x.volume,
          time: x.time,
          color:
            x.close >= x.open
              ? light
                ? "#91daca"
                : "#17554d"
              : light
                ? "#f1a3ae"
                : "#643041",
        })),
      );
    }
    for (const key of Object.keys(colors)) {
      const group =
        {
          Base: "Bollinger",
          Baja: "Bollinger",
          D: "Estocástico",
          Señal: "MACD",
        }[key] || key;
      if (!shown.includes(group) || key === "Volumen") continue;
      const sub = ["MACD", "RSI", "Estocástico", "ATR"].includes(group);
      const l = chart.addLineSeries({
        color: indicatorColor(key, light),
        lineWidth: 1,
        priceScaleId: sub ? group : "right",
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
      });
      if (sub)
        l.priceScale().applyOptions({
          scaleMargins: { top: 0.78, bottom: 0.03 },
        });
      l.setData(
        rows
          .filter((x) => Number.isFinite(x[key]))
          .map((x) => ({ time: x.time, value: x[key] })),
      );
      if (key === "RSI")
        for (const price of [p.Inferior, p.Superior])
          l.createPriceLine({
            price,
            color: "#685691",
            lineStyle: 2,
            axisLabelVisible: false,
          });
    }
    const scale = chart.timeScale();
    if (rows.length) {
      const { from, to, partial } = initial;
      scale.setVisibleLogicalRange(range.current || { from, to });
      const update = () => {
        const visible = scale.getVisibleRange();
        if (visible)
          onVisible({ start: visible.from, end: visible.to, partial });
      };
      scale.subscribeVisibleTimeRangeChange(update);
      update();
    }
    chart.subscribeCrosshairMove((e) =>
      onHover(rows.find((x) => x.time === e.time)),
    );
    chart.subscribeClick((e) => {
      if (draw && e.point) onLine(cs.coordinateToPrice(e.point.y));
    });
    return () => {
      if (rows.length && el.current?.clientWidth)
        range.current = scale.getVisibleLogicalRange();
      chart.remove();
    };
  }, [rows, shown, lines, draw, prefs]);
  return <div ref={el} className="graph" />;
}
