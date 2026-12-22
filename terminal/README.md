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
