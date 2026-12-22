# Pulso
[Mercados](https://leofinanciero.github.io/inversiones/pulso/) · [Simulador](https://leofinanciero.github.io/inversiones/pulso/simulador.html)

Para ejecutar el servidor local usa Node 24, entra en terminal, ejecuta npm ci y npm run dev. Abre http://127.0.0.1:5173. Configura SEC_USER_AGENT con nombre y contacto para consultas a EDGAR. El radar usa 1000 símbolos del directorio SEC. Depende de la disponibilidad de las fuentes externas. No expongas el servidor de desarrollo a Internet.

Para actualizar la versión estática ejecuta sh publish.sh desde terminal y publica los cambios de pulso en main. El gráfico de TradingView depende de terceros y puede tener retraso. El simulador usa precios ficticios diarios calculados en el navegador y una muestra histórica fija de 21 empresas de SEC EDGAR. Las operaciones se guardan en el dispositivo. El servidor local proporciona noticias, otras temporalidades y actualización de datos. La web estática no ejecuta el servidor.

Uso educativo. Sin asesoría financiera ni garantía de rendimientos. Gráficos con [Lightweight Charts de TradingView](https://www.tradingview.com/).
