set -eu
npm test
VITE_PAGES=1 npm run build -- --base=./
mkdir -p ../pulso
cp -R dist/assets ../pulso/
cp dist/index.html ../pulso/simulador.html
cp market.html ../pulso/index.html
if [ -n "${VITE_BACKEND:-}" ]; then
 cp dist/index.html ../pulso/terminal.html
 node connect.mjs
fi
