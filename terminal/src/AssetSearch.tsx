import { useEffect, useState } from "react";
import { rankAssets, validSymbol } from "./rankAssets.js";
import { pages, request } from "./pages.js";
import { ticker } from "./ticker.js";
import { tr } from "./preferences";
import catalog from "../data/picks.json";

const catalogAssets = catalog.map(({ D, C }) => ({ symbol: ticker(D), name: C }));

export default function AssetSearch({ names, select, close }) {
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [response, setResponse] = useState({ query: "", assets: [] });
  const text = query.trim();
  const remote = response.query === text ? response.assets : [];
  const popular = Object.entries(names).map(([symbol, name]) => ({ symbol, name }));
  const results = rankAssets(text ? [...remote, ...popular, ...catalogAssets] : popular, text);
  const active = Math.min(highlight, results.length - 1);

  useEffect(() => {
    if (pages || text.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await request("/api/search?q=" + encodeURIComponent(text), {
          signal: controller.signal,
        });
        const assets = await result.json();
        if (!controller.signal.aborted && Array.isArray(assets)) setResponse({ query: text, assets });
      } catch {
        // The bundled catalog still supplies suggestions.
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  return (
    <>
      <input autoFocus role="combobox" aria-label={tr("Buscar por nombre o ticker")}
        aria-autocomplete="list" aria-controls="asset-results" aria-expanded={results.length > 0}
        aria-activedescendant={active >= 0 ? "asset-option-" + active : undefined}
        placeholder={tr("Buscar por nombre o ticker")} value={query} maxLength={80}
        onChange={(event) => { setQuery(event.target.value); setHighlight(0); }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (results.length) setHighlight((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (results[active]) select(results[active].symbol);
            else if (validSymbol(text.toUpperCase())) select(text.toUpperCase());
          }
        }}
      />
      <div id="asset-results" role="listbox" aria-label={tr("Resultados de activos")}>
        {results.map((asset, index) => (
          <button type="button" tabIndex={-1} className="pair w-full asset-option"
            role="option" aria-selected={index === active} id={"asset-option-" + index}
            key={asset.symbol} onMouseEnter={() => setHighlight(index)}
            onClick={() => select(asset.symbol)}>
            <strong>{asset.symbol}</strong>
            <small>{asset.name}{asset.market && " · " + asset.market}</small>
          </button>
        ))}
      </div>
      {!results.length && <p role="status">{tr("Sin coincidencias. También puedes ingresar un ticker exacto.")}</p>}
    </>
  );
}
