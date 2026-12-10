# Integración: juego original + narrador por código

**Qué cambió**
- `index.html` conserva pantallas, estilos, emblemas, íconos y audio; la lógica de Groq/lore/prompts fue reemplazada por el narrador (lore viejo en `docs/lore-juego-previo.md`). Versión 0.5.0.
- `js/puente-narrador.js` (módulo ES) importa `../narrador/index.js` y expone `window.Narrador` (`turno`, `vista`, `mochila`, `diario`, `botones`, `acciones`, `ia`…). Se carga con `import()` desde el juego; si falla, la portada muestra el motivo.
- Prioridad: código → Groq → IA local → plantilla. No se muestra nada sobre tokens (429 se traduce a texto neutro en el probador de claves).
- Copiado solo lo que el navegador usa: `narrador/` (sin tests; incluye `narrador/prueba/{filaOpciones,iaLocalPagina,noEntendidas,panel,ampliado}.js`, que importa el puente), 2 archivos de `core/`, `data/{contenido,diccionarios,config}`. `persistencia/` no se copió: nada la importa (lo comprueba `tools/verificar.mjs`).
- Nuevos: fuentes woff2 locales (solo subset latin), `icon-192.png`, `icon-512-maskable.png`, `sw.js` con precache de todo el juego (lo genera `tools/construir.mjs`), aviso "Hay una versión nueva".

**localStorage** (mismas claves del juego): `avaloriaGroqApiKey`, `personajeState` (v2, con `estadoNarrador`), `worldChronicle` (solo vidas anteriores), `avaloriaSaveSlot`, `avaloriaAudioPrefs`. Nuevas: `avaloriaDensidad`, `avaloriaIaLocalAvisada`, y las de la IA local (`ialocal_activa`, `ialocal_bloqueada`; sessionStorage `ialocal_cargando`), `avaloria_no_entendidas` (frases no entendidas). Partidas con formato viejo se ignoran. Registros de turnos: solo memoria.

**Decisiones / supuestos**
- Quité el bloque `skill:chrome` del `<head>` (crédito de otra herramienta, no del juego) y "Notas del narrador" (era el canon inventado por Groq).
- Año = 763 + días/360 (el narrador cuenta días); estación del calendario del narrador. Hora inicial 08:00.
- Fondo por escena: mercado/plaza→mercado, archivo→archivo, taberna, biblioteca/aula→conocimiento, caminos/cruce→camino, lago→bosque, puente→frontera; exteriores entre 21:00 y 05:00→noche.
- Texto inicial de la partida: frase del juego original con lugar y monedas del narrador. Muerte: pantalla original con el texto del turno fatal, 1,4 s después.
- Aviso de IA local: una sola vez; chip y sección solo si el dispositivo es compatible. Clave de Groq vacía = se borra.
- `avaloria-juego.html` no venía adjunto: no se usó.

**Publicación**
- El workflow (`.github/workflows/static.yml`) corre `tools/verificar.mjs` y ESLint (`eslint.config.mjs`); si pasan, `tools/construir.mjs` arma `_site/` y solo eso se publica (sin `docs/`, `tools/` ni `.md`).
- `construir.mjs` precachea todos los archivos publicados (el juego funciona sin conexión desde la primera visita) y pone en `CACHE_NAME` una huella del contenido: no se sube el número a mano. Si un archivo del precache falla al instalar, la instalación del SW falla entera y se reintenta (antes quedaba con la caché vacía).
- El SW solo borra cachés `avaloria-cache-*`: `avaloria-debug.github.io` lo comparten otros sitios.
- `icon-512.png` ahora mide 512×512 (63 KB; antes 1254 px y 606 KB).

**IA local**
- Los 4 `modeloId` del manifest, sus URLs y la API que usa `narrador/iaLocal/motor.js` (`CreateMLCEngine`, `chat.completions.create`, `extra_body.enable_thinking`, `unload`) existen en `@mlc-ai/web-llm@0.2.79` (revisado contra el código publicado en npm).
- `node tools/verificar-modelo.mjs` repite esa comprobación con red y compara `tamanoMB` con el tamaño real en Hugging Face (`--sin-hf` para omitirlo).
- Sigue sin verificar: WebGPU y la descarga real del modelo en un celular.

**Contenido ampliado (criterio de carga)**
- Beta: en el navegador cargan las tandas `a_aprobar` (38 archivos, recontados con el manifest tras sumar `t49` y `t50`); el canon propuesto `a_aprobar_canon` (`calendario`, `t16`, `t21`, `t22`, `t27`, `valores`) no carga hasta que se apruebe. El criterio vive en `OPCIONES_AMPLIADO_PRODUCCION` (`narrador/contenidoAmpliado.js`) y `tools/verificar.mjs` comprueba que Node y el navegador cargan lo mismo.
- Módulos de narración agregados por el runbook (`runbook-narracion/`): `ancla.js` (lugar, hora y clima), `presentacion.js` (primera mención del NPC), `cuerpo.js` (dolor y latidos), `ritmo.js` (unión de oraciones cortas) e `iaLocal/estilo.js` (IA local como estilista, con reglas de lo que puede tocar y fallo sin costo) y `cielo.js` (D1/D2: un solo criterio para que el cielo respete el clima y la hora; lo usan `ancla.js`, `historial.js`, `ampliado.js` y `sugerencias.js`). Contenido nuevo: `t43-anclas`, `t44-presentacion`, `t45-cuerpo`, `t48-cielo`, `t49-despertar` y `t50-ayuda`.
- Decisión de D3 (estilista): obliga a conservar solo el alias de focos de clase animal y objeto y el nombre de los NPC presentes; polvo, luz, ruido, lugares y gente anónima quedan libres. Objetos prohibidos: armas más herramientas (antorcha, cuerda, ganzúa, martillo, linterna, brújula, pala, cayado). D4: tres fallos seguidos la pausan 5 minutos y una llamada de prueba decide si vuelve; `registros.estilista()` en el puente muestra intentos, usados y descartes por motivo.
- Pruebas de la narración: `node runbook-narracion/verificar-narracion.mjs todo` (fases P1–P5, C1–C7, D1–D7, E1–E8 y F1–F9) y `node tools/probar-narracion.mjs` (20 partidas × 80 turnos; corre en el workflow antes de ESLint).
- Excepción conocida: `valores.json` (canon) lo importan en forma estática `economia/` y `combate/`, así que se usa igual. Aprobarlo o moverlo a la carga por estado queda pendiente.
- `casos` (`narrador/casos/`, `data/contenido/casos.json`) no está conectado: nadie pasa `opciones.casos` a `narrar`. Se deja como está hasta decidir cuándo se activan los casos.

**Dónde van los cambios**
- `narrador/` se copia desde el repo de origen (el de los tests). Los módulos de `narrador/prueba/` que usa el juego (`panel`, `filaOpciones`, `ampliado`, `noEntendidas`, `iaLocalPagina`) quedan ahí a propósito: moverlos acá divergiría del origen. Si se quieren en `narrador/ui/`, hay que renombrar en el repo de origen (con sus tests) y volver a copiar.
- Lo propio de este repo: `index.html`, `js/`, `sw.js`, `tools/`, `.github/`, `eslint.config.mjs`, docs.

**PENDIENTE (sin tocar)**
1. **Voseo**: el narrador habla en voseo ("Perdés", "mirás"); el juego usa "usted".
   - A) Convertir por código en el puente: rápido y sin tocar `data/`; riesgo: "te/tu" no mapea solo a "lo/la/su" (género), irregulares, diálogos de NPC, y no cubre texto de Groq/IA local.
   - B) Reescribir el contenido: calidad pareja; costo alto (~1 MB de JSON), hay que revalidar con las pruebas del narrador y mantener dos versiones del contenido.
2. Los rasgos del personaje se guardan pero no afectan al narrador.
3. Los lugares ahora son los del narrador (Mercado Circular, Archivo Real, etc.).

**Verificado**: `node tools/verificar.mjs` (archivos, módulos `.json.js` al día, imports, humo Node, compatibilidad con el navegador mínimo); histórico: en una etapa anterior se probó a mano en Chromium (Playwright, 412×915 táctil; esas pruebas no están en el repo ni se repiten en el CI, ver G9): nueva partida, texto libre, botones, Acciones (24), Mochila, Diario, Ajustes, viaje, guardar/continuar, partida vieja ignorada, combate, muerte, atrás cierra modales, offline sin Groq ni IA local, motivos de no compatibilidad (sin WebGPU, WebView, iOS), flujo real de SW nuevo → toast → recarga; ESLint `no-undef` sin errores.
**Sin verificar**: instalación real de la IA local (WebGPU, WebLLM, descarga del modelo); Groq con clave real; Android real (instalar PWA, atrás físico, pantalla completa); GitHub Pages/Actions; Safari/Firefox. Navegador mínimo: ver más abajo.

**Pruebas en el workflow**: `verificar-narracion.mjs` corre en CI antes de `probar-narracion.mjs`, en cinco pasos para que ninguno pase de ~80 s (`todo` tarda unos 150 s): `P1…C7 D3…E8` ~52 s, `D1 D2` ~71 s (12 000 turnos cada una), `F1…F9` ~73 s, `G1…G4` ~65 s y `G5…G10` ~51 s (medido el 29/11/2026; ningún paso debe pasar de ~80 s). Las fases nuevas se agregan al último paso; si ese pasa de ~80 s, abrir uno más. Una fase sola (por ejemplo `F6`) también corre D1 y D2 al final, por eso tarda más que dentro de la lista.

**Navegador mínimo**: Chrome/Edge 98+, Safari/iOS 15.4+, Firefox 94+ (fuente única: `tools/navegador-minimo.json`, que verifica el auditor `tools/compat-navegador.mjs`; por `structuredClone`, `Object.hasOwn` y `.at()`). Desde G3 la paleta tiene colores de respaldo en hexadecimal; el aspecto visual en Chrome 98–110 y Firefox 94–112 sigue sin probarse en un navegador real. Desde F3 los datos JSON se importan como módulos `.json.js` generados (`node tools/generar-modulos-json.mjs`; `tools/verificar.mjs` falla si alguno está desactualizado), sin `import … with { type: 'json' }`, que exigía Chrome 123 / iOS 17.2 / Firefox 138. Sin polyfills: iOS menor a 15.4 sigue sin arrancar. Pendiente (manual): abrir la página en un iPhone con iOS 15.4–17.1 y en un Android con Chrome menor a 123 (98+); anotar el resultado acá.

**Versiones**: `v0.5.0` (`APP_VERSION` en `index.html`, se ve en la portada) es la versión de la app; el número de `narrador/version.js` (hoy 0.0.163, se ve en la página de prueba del narrador) es la versión del narrador y sube 0.0.1 con cada cambio en `narrador/` o `js/`. Son independientes: ninguna se deduce de la otra.

**Resultado de las pruebas manuales**: todavía ninguna (no hay equipo ni navegador real en el entorno de trabajo).

**No probado (lo responde una persona)**:
- Navegador real en iPhone (iOS 15.4 en adelante; con iOS más viejo debe aparecer el cartel de «iOS 15.4») y en Android (Chrome 98 en adelante): que arranque (F1, F3).
- Chrome real: que el día del encabezado suba después de un viaje largo (F7).
- WebGPU con un modelo real de IA local.
- Groq con una clave real.
- Primera ejecución del workflow en GitHub (acciones nuevas de F8).

Todo lo demás corre en Node con motores falsos (`verificar-narracion.mjs`, `probar-narracion.mjs`).

**Acciones del workflow** (`.github/workflows/static.yml`; versiones vigentes según las páginas de releases de cada acción al 28/11/2026, F8):
- `actions/checkout@v7` (7.0.1)
- `actions/setup-node@v7` (7.1.0), con `node-version: 22`
- `actions/configure-pages@v6` (6.0.0)
- `actions/upload-pages-artifact@v5` (5.0.0; usa `upload-artifact` v7 y exige `deploy-pages` v4 o más nuevo)
- `actions/deploy-pages@v5` (5.0.1)
- `actions/upload-artifact@v7` (la mayor que usa `upload-pages-artifact` v5; la usa el trabajo `navegador` de G9 para subir las capturas; versión exacta sin verificar: primera ejecución pendiente en GitHub)

`upload-pages-artifact` deja afuera los archivos ocultos desde la v4: `_site` solo tiene `.nojekyll`, que con publicación por Actions no hace falta (no hay Jekyll). `checkout@v7` bloquea el checkout de forks en `pull_request_target`/`workflow_run`; el workflow solo corre en `push` y `workflow_dispatch`. **Verificar la primera ejecución en GitHub** (no se pudo probar acá). Si el deploy falla con «No artifacts named github-pages were found», volver a correr el trabajo (problema conocido de `deploy-pages` en noviembre de 2026; no se cambió nada por eso).

## Herramientas de desarrollo (G1)
- El juego no usa npm. `package.json` y `package-lock.json` solo fijan las herramientas de verificación; todas las versiones son exactas.
- Instalar: `npm ci --no-audit --no-fund` (el workflow hace lo mismo antes de verificar). `node_modules/` está en `.gitignore` y no se publica (`tools/construir.mjs` solo copia su lista `INCLUIR`).
- ESLint 9.39.5 es la última 9.x y está en mantenimiento (la vigente es 10.16.0, 28/11/2026): migrar es otro plan; por eso las versiones no se suben en este paso.

## Saltos de línea (G5)
- `.gitattributes` fuerza LF en todo el repo (`* text=auto eol=lf`; `*.png` y `*.woff2` binarios): en Windows, `autocrlf` dejaba los `.json.js` en CRLF y `generar-modulos-json.mjs --verificar` daba una falsa alarma de «desactualizado» en la PC del autor (en GitHub no). Además `--verificar` ignora `\r\n`; la escritura sigue generando `\n`.
- La prueba `G5` corre las herramientas en una copia del repo con todos los textos en CRLF.

## Almacenamiento del navegador (G7)
- Todo acceso a `localStorage` pasa por `almacenLeer`, `almacenEscribir` y `almacenBorrar` (bloque `// <almacen>` al inicio del script de `index.html`); nunca lanzan, así que con las cookies bloqueadas el juego sigue (sin guardar). `tools/regla-almacen.mjs`, que corre `tools/verificar.mjs`, prohíbe `localStorage.` fuera de ese bloque y en `js/`.

## Problemas conocidos y qué los vigila (H11)
Método, no cifras: cada problema de la auditoría del 29/11/2026 tiene una prueba que falla si vuelve a aparecer.

| Problema | Qué lo vigila |
|---|---|
| Nombrar `localStorage` lanza `SecurityError` con los datos del sitio bloqueados | Regla de ESLint (`tools/almacen-reglas.mjs`), `tools/regla-almacen.mjs` y `tools/entorno-hostil.mjs` (el puente real con fallas del navegador; paso 8 de `tools/verificar.mjs`) |
| Modelo de Groq dado de baja; la prueba de clave usaba otro pedido que la narración | `narrador/ia.js` es el único lugar con modelos (H2 busca cadenas); modelo de reserva; `tools/vigilar-groq.mjs` + `vigilancia.yml` (semanal, aparte del despliegue) |
| Reintentos sin fin cuando Groq no responde | `narrador/cortacircuito.js` y `tools/simular-groq.mjs` (el puente real con http y reloj falsos) |
| Partida perdida si el navegador borra los datos | `js/partida-archivo.js` (exportar/importar) y el escenario de exportar/importar del entorno hostil |
| Texto pegado con caracteres invisibles | `narrador/entrada.js` y la medición de variantes de escritura |
| Lectores de pantalla y mensajes en «usted» | Prueba H7 (atributos del chat, botones con nombre, formas de «usted») |
| Frases de relleno que se repiten | `tools/variedad.mjs` + `runbook-narracion/variedad-baseline.json` (escalera: nunca sube) |
| Muerte con órdenes pacíficas | `tools/mortalidad.mjs` (solo se mide; las decisiones están en `AAPROBAR.md`) |
| Fallas que solo se ven en un navegador real | `tools/probar-navegador.mjs` y el trabajo `navegador` del CI (no bloquea la publicación; primera ejecución pendiente en GitHub) |

## Qué no se probó (G10; lo responde una persona)
- Navegador real en iPhone y Android (arranque, guardar y continuar, cartel de navegador viejo).
- Aspecto de la paleta en Chrome 98–110 y Firefox 94–112 (G3: hay colores de respaldo en hexadecimal, pero no se vieron en un navegador real).
- WebGPU con un modelo real (IA local) y Groq con una clave real.
- Primera ejecución del workflow en GitHub (incluido `npm ci`).
- Primera ejecución en GitHub de `vigilancia.yml` y del trabajo `navegador` (Chromium, Firefox y WebKit reales): en el entorno de trabajo no se pudieron descargar navegadores.
- Groq real (modelo dado de baja, modelo de reserva, 429, prueba de clave), la descarga del archivo de partida en Safari/iOS y Chrome Android, y el selector de archivos al importar.
- G9 (pruebas con navegador real en el CI): `G9: sí` (02/12/2026). `tools/probar-navegador.mjs` (Chromium, Firefox y WebKit a 412×915 táctil) y el trabajo `navegador` de `static.yml` existen; **primera ejecución pendiente en GitHub**: en el entorno de trabajo no se pudieron descargar los navegadores, así que el script solo pasó `node --check`, ESLint y una prueba del servidor con subruta. No bloquea la publicación. Pruebas manuales hechas: ninguna en esta etapa.

## Herrería (`js/herreria/`)
- Taller fuera del mapa: botón **Taller** en la fila de herramientas (no en combate). `motor.js` = reglas puras y deterministas (sin IA ni azar); `taller.js` = menú y pantalla de trabajo en canvas 2D pixelado (mouse, toque con guía desplazada, teclas F/G/espacio).
- Datos configurables en `data/herreria/herreria.json` (materiales, formas base, diseños, variantes, ofertas de NPC, planos). Todo lo marcado `pendiente` es propuesta: no está en el canon.
- Estado en `estado.ext.herreria` (diseños, variantes, maestrías, trabajos en curso); se guarda tras cada acción. Al salir o recargar la pieza se enfría.
- Inventario real: materiales `objeto_barra_hierro`, `objeto_barra_acero`, `objeto_madera_mango` (tipo `material`, se compran a Ivor o Brenn); lo forjado entra con `herreria: { calidad, rango, rasgos… }`.
- Pruebas: `node tools/probar-herreria.mjs` (también en el workflow).

## Próximo plan
- `runbook-narracion/runbook-correcciones-6.md` (H1–H11) está hecho (H8, «no por ahora», quedó omitido). Datos y pruebas de concepto en `runbook-narracion/referencia-H/`. Lo que falta decidir está en `runbook-narracion/AAPROBAR.md`: opciones de mortalidad (H10), pasar a código las variantes de `TEXTO_DUDA` y la compra de pan (H9), el paso 2 de H9 (el motor no repite las últimas variantes), guardar la clave aunque no se pueda comprobar (H2) y los textos en voseo (H5, H7).
