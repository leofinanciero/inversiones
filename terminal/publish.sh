set -eu
npm test
npm run build -- --base=./
mkdir -p ../pulso
cp -R dist/assets ../pulso/
cp dist/index.html ../pulso/simulador.html
cp market.html ../pulso/index.html
