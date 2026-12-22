import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
export const production = process.env.NODE_ENV === "production";
const allowed = new Set(
  [process.env.PUBLIC_ORIGIN, process.env.RENDER_EXTERNAL_URL].filter(Boolean),
);
export function accepts(req) {
  return !production || !req.headers.origin || allowed.has(req.headers.origin);
}
const files = new Map();
if (production) {
  files.set("/", [readFileSync("dist/index.html"), "text/html; charset=utf-8"]);
  for (const name of readdirSync("dist/assets")) {
    if (!/^[a-zA-Z0-9_.-]+\.(css|js)$/.test(name)) continue;
    files.set("/assets/" + name, [
      readFileSync("dist/assets/" + name),
      name.endsWith("js") ? "text/javascript" : "text/css",
    ]);
  }
}
const limits = new Map();
export function quota(req, weight = 1) {
  if (!production) return true;
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress)
    .split(",")
    .at(-1)
    .trim();
  const now = Date.now();
  let bucket = limits.get(ip);
  if (!bucket || now > bucket.until) {
    if (limits.size >= 5000) limits.delete(limits.keys().next().value);
    bucket = { used: 0, until: now + 60000 };
    limits.set(ip, bucket);
  }
  return (bucket.used += weight) <= 240;
}
export function send(res, body, mime = "application/json") {
  res.setHeader("Content-Type", mime);
  if (
    body.length > 1000 &&
    /\bgzip\b/.test(res.req.headers["accept-encoding"] || "")
  ) {
    res.setHeader("Content-Encoding", "gzip");
    body = gzipSync(body, { level: 2 });
  }
  res.end(body);
}
export function serve(path, res) {
  const file = files.get(path);
  if (file) return send(res, ...file);
  res.writeHead(404).end();
}
