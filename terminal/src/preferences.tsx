import { useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Sun, Moon, Languages, Type, Minus, Plus, X } from "lucide-react";
import en from "./en.json";

const fonts = {
  System: "system-ui, sans-serif",
  Arial: "Arial, sans-serif",
  Georgia: "Georgia, serif",
  Verdana: "Verdana, sans-serif",
  Monospace: "ui-monospace, monospace",
};
const defaults = { english: false, light: false, font: "System", size: 14 };
const key = "pulso-display";
let current = { ...defaults };
const listeners = new Set<() => void>();
function update(patch: Partial<typeof defaults>) {
  const next = { ...current, ...patch };
  current = {
    english: next.english === true,
    light: next.light === true,
    font: Object.hasOwn(fonts, next.font) ? next.font : "System",
    size: Number.isInteger(next.size)
      ? Math.max(12, Math.min(18, next.size))
      : 14,
  };
  const root = document.documentElement;
  root.lang = current.english ? "en" : "es";
  root.dataset.theme = current.light ? "light" : "dark";
  root.style.colorScheme = root.dataset.theme;
  root.style.fontFamily = fonts[current.font];
  root.style.fontSize = current.size + "px";
  try {
    localStorage.setItem(key, JSON.stringify(current));
  } catch {}
  listeners.forEach((fn) => fn());
}
try {
  update(JSON.parse(localStorage.getItem(key) || "{}"));
} catch {
  update({});
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const usePreferences = () =>
  useSyncExternalStore(subscribe, () => current);
export const locale = () => (current.english ? "en-US" : "es-MX");
export function tr(value: any): any {
  if (!current.english || typeof value !== "string") return value;
  const k = value.trim().replace(/\s+/g, " ");
  if (Object.hasOwn(en, k)) return value.replace(value.trim(), () => en[k]);
  if (value.includes(" · ")) return value.split(" · ").map(tr).join(" · ");
  return value.replace(/(\d+) de 11 campos/, "$1 of 11 fields");
}
export function DisplayControls() {
  const { english, light, size, font } = usePreferences();
  const panel = useRef<HTMLDialogElement>(null);
  const theme = english
    ? light
      ? "Dark mode"
      : "Light mode"
    : light
      ? "Modo oscuro"
      : "Modo claro";
  const language = english ? "Español" : "English";
  const type = english ? "Font and size" : "Tipo y tamaño de letra";
  return (
    <div className="display-controls">
      <button
        title={theme}
        aria-label={theme}
        onClick={() => update({ light: !light })}
      >
        {light ? <Moon /> : <Sun />}
      </button>
      <button
        title={language}
        aria-label={language}
        onClick={() => update({ english: !english })}
      >
        <Languages />
        {english ? "ES" : "EN"}
      </button>
      <button
        title={type}
        aria-label={type}
        onClick={() => panel.current?.showModal()}
      >
        <Type />
      </button>
      {createPortal(
        <dialog
          ref={panel}
          className="font-panel"
          aria-label={type}
          onClick={(e) => {
            if (e.target === e.currentTarget) panel.current?.close();
          }}
        >
          <div>
            <h2>
              {type}
              <button
                aria-label={english ? "Close" : "Cerrar"}
                onClick={() => panel.current.close()}
              >
                <X />
              </button>
            </h2>
            <label>
              {english ? "Font" : "Fuente"}
              <select
                value={font}
                onChange={(e) => update({ font: e.target.value })}
              >
                {Object.keys(fonts).map((f) => (
                  <option key={f} value={f}>
                    {f === "System" && !english ? "Sistema" : f}
                  </option>
                ))}
              </select>
            </label>
            <div>
              {english ? "Size" : "Tamaño"}
              <button
                disabled={size <= 12}
                aria-label={english ? "Decrease" : "Reducir"}
                onClick={() => update({ size: size - 1 })}
              >
                <Minus />
              </button>
              <output>{size} px</output>
              <button
                disabled={size >= 18}
                aria-label={english ? "Increase" : "Aumentar"}
                onClick={() => update({ size: size + 1 })}
              >
                <Plus />
              </button>
            </div>
            <button
              onClick={() =>
                update({ font: defaults.font, size: defaults.size })
              }
            >
              {english ? "Reset font" : "Restablecer fuente"}
            </button>
          </div>
        </dialog>,
        document.body,
      )}
    </div>
  );
}
