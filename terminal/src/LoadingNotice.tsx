import { tr } from "./preferences";

export default function LoadingNotice({ label = "Cargando…" }) {
  return (
    <span className="loading-notice" role="status">
      <span className="loading-spinner" aria-hidden="true" />
      {tr(label)}
    </span>
  );
}
