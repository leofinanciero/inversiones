# Pulso
[Mercados](https://leofinanciero.github.io/inversiones/pulso/) · [Simulador](https://leofinanciero.github.io/inversiones/pulso/simulador.html)

Para ejecutar el servidor local usa Node 24, entra en terminal, ejecuta npm ci y npm run dev. Abre http://127.0.0.1:5173. Configura SEC_USER_AGENT con nombre y contacto para consultas a EDGAR. El radar usa 1000 símbolos del directorio SEC. Depende de la disponibilidad de las fuentes externas. No expongas el servidor de desarrollo a Internet.

Para actualizar la versión estática ejecuta sh publish.sh desde terminal y publica los cambios de pulso en main. El gráfico de TradingView depende de terceros y puede tener retraso. El simulador usa precios ficticios diarios calculados en el navegador y una muestra histórica fija de 21 empresas de SEC EDGAR. Las operaciones se guardan en el dispositivo. El servidor local proporciona noticias, otras temporalidades y actualización de datos. La web estática no ejecuta el servidor.

Uso educativo. Sin asesoría financiera ni garantía de rendimientos. Gráficos con [Lightweight Charts de TradingView](https://www.tradingview.com/).

## Backend público

[Desplegar en Render Free](https://render.com/deploy?repo=https://github.com/leofinanciero/inversiones)

El blueprint de la raíz compila y sirve la terminal y la API en el mismo dominio con HTTPS y WebSocket. No requiere Vite en ejecución. Configura SEC_USER_AGENT con un contacto válido. El proceso solo lee el directorio público de símbolos y usa un disco efímero para su caché. En el plan gratuito el servicio puede suspenderse tras 15 minutos sin tráfico.

Desde terminal, con Node 24 y npm ci, ejecuta estos comandos sustituyendo el dominio por el servicio verificado en tu panel.

```sh
export VITE_BACKEND=https://TU-SERVICIO.onrender.com
node verify.mjs "$VITE_BACKEND"
sh publish.sh
```

Publica los archivos generados de pulso en main para habilitar la terminal en Pages. La ruta simulador.html sigue usando precios ficticios, con operaciones independientes. La terminal conectada consulta el activo abierto cada 20 segundos y actualiza el radar en lotes de 20 cada tres minutos aproximadamente. Los datos pueden tener retrasos o interrupciones. Para probar un ciclo local usa npm run build y FULL_SCAN=1 node verify.mjs.

## Auditoría de PICKS

[Terminal pública](https://leofinanciero.github.io/inversiones/pulso/terminal.html). En PICKS abre el activo y después «Fuentes y puntaje» para ver el resultado por criterio. La fecha de consulta y la de cierre fiscal son distintas.

- Yahoo Finance es la fuente principal de flujos anuales, últimos doce meses y balances en USD. Se elige el último cierre con ventas, utilidad y activos compatibles. Si faltan ventas totales se identifican los ingresos operativos. La aplicación intenta renovar los estados cada 24 horas en ejecución, con espera tras respuestas 429 o 403 y reintento de fallos. Puede recurrir a EDGAR, estados históricos identificados o métricas parciales.
- El radar de cierres, los informes y las velas completas tienen colas distintas. Los cierres permiten calcular medias, MACD, cruces y RSI. ATR, estocástico y volumen requieren velas completas.
- El puntaje público sustituye los campos propietarios del Excel. Cada criterio satisfecho suma un punto. La calidad evalúa ROIC anual ≥20 %, ROE ≥15 % junto con deuda/capital entre 0 y 60 %, y FCF/utilidad ≥1 con utilidad positiva. La valuación evalúa EV/EBIT entre 0 y 10, P/E entre 0 y 15 y P/ventas entre 0 y 2, siempre con límite inferior excluido, además de FCF/capitalización ≥4 %. La salud usa Piotroski ≥7, Altman ≥3 y Beneish ≤−1.78.
- ROIC usa utilidad operativa después de impuestos sobre deuda más capital contable menos efectivo. Se usan aproximaciones anuales para los modelos contables, incluida la variación de acciones para la dilución. P/E no se calcula con pérdidas. Las financieras y fondos pueden requerir modelos diferentes.
- Los históricos de cinco años marcados con asterisco usan datos SEC de ejercicios coincidentes con tolerancia de siete días. EPS usa la media de las variaciones interanuales, ventas usa CAGR. La cobertura histórica es limitada.
- Un resultado de 5/6 significa cinco aciertos de seis observables. El filtro de mínimo exige los diez y descarta informes marcados como vencidos. Un guion significa dato insuficiente.

Ejecuta npm test para las pruebas deterministas y node audit.mjs para comprobar el radar público. Con node audit.mjs --wait se toman muestras hasta completar el barrido o agotar 40 consultas. La caché del servidor gratuito se pierde si la instancia se apaga. La disponibilidad de Yahoo no está garantizada.
