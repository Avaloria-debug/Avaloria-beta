// Vigilancia de las bajas de modelos de Groq (H4). Sin dependencias. Lo corre .github/workflows/vigilancia.yml cada semana.
//   node tools/vigilar-groq.mjs                       baja la página pública de bajas y mira si el modelo del juego figura
//   node tools/vigilar-groq.mjs <archivo.md>          usa un archivo local (tools/fixtures/groq-deprecations.fixture.md) en vez de la red
//   node tools/vigilar-groq.mjs --raiz <carpeta>      mira el narrador/ia.js de otra copia del repo (lo usa la prueba H4)
// Sale en 1 solo si el modelo (`MODELO` de narrador/ia.js) figura como dado de baja. Sin red, con respuesta que no es 200 o con una
// página de formato desconocido: avisa y sale en 0 (sin falsas alarmas). `verificadoEl` viejo (>120 días): avisa, nunca falla.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ_DEFECTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const URL_BAJAS = 'https://console.groq.com/docs/deprecations.md';
const DIAS_VIGENCIA = 120;
const limpiar = (c) => c.trim().replace(/^`+|`+$/g, '').trim();

/** Lee las filas `| modelo | MM/DD/AA | reemplazo |` de todas las tablas. → [{ modelo, fecha: 'AAAA-MM-DD', reemplazo }] */
export function leerBajas(texto) {
  const filas = [];
  for (const linea of String(texto).split(/\r?\n/)) {
    if (!/^\s*\|/.test(linea)) continue;
    const celdas = linea.trim().replace(/^\||\|$/g, '').split('|').map(limpiar);
    if (celdas.length < 3) continue;
    const f = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(celdas[1]);
    if (!f) continue; // encabezados y separadores
    filas.push({ modelo: celdas[0], fecha: `20${f[3]}-${f[1]}-${f[2]}`, reemplazo: celdas[2] });
  }
  return filas;
}

export function modeloDelJuego(raiz = RAIZ_DEFECTO) {
  const m = /export const MODELO = '([^']+)'/.exec(fs.readFileSync(path.join(raiz, 'narrador/ia.js'), 'utf8'));
  if (!m) throw new Error('no encontré MODELO en narrador/ia.js');
  return m[1];
}

/** MODELO_RESERVA de narrador/ia.js (null si no hay). */
export function modeloDeReserva(raiz = RAIZ_DEFECTO) {
  return /export const MODELO_RESERVA = '([^']+)'/.exec(fs.readFileSync(path.join(raiz, 'narrador/ia.js'), 'utf8'))?.[1] ?? null;
}

/** Días desde `verificadoEl` hasta hoy (null si no hay fecha válida). */
export function diasDesde(fecha, hoy = new Date()) {
  const t = Date.parse(fecha);
  return Number.isFinite(t) ? Math.floor((hoy.getTime() - t) / 86_400_000) : null;
}

async function main() {
  const args = process.argv.slice(2);
  const iRaiz = args.indexOf('--raiz');
  const raiz = iRaiz >= 0 ? path.resolve(args[iRaiz + 1]) : RAIZ_DEFECTO;
  const archivo = args.find((a, i) => !a.startsWith('--') && (iRaiz < 0 || i !== iRaiz + 1));
  const modelo = modeloDelJuego(raiz);
  const reserva = modeloDeReserva(raiz);
  // Vigencia de la verificación manual (nunca falla).
  try {
    const v = JSON.parse(fs.readFileSync(path.join(raiz, 'tools/vigencia.json'), 'utf8')).groq;
    const dias = diasDesde(v?.verificadoEl);
    if (dias === null) console.log('aviso: tools/vigencia.json no tiene un verificadoEl válido');
    else if (dias > DIAS_VIGENCIA) console.log(`aviso: la última verificación a mano de Groq fue hace ${dias} días (${v.verificadoEl}); conviene revisar ${v.fuente ?? URL_BAJAS}`);
    if (v?.modelo && v.modelo !== modelo) console.log(`aviso: tools/vigencia.json dice «${v.modelo}» y narrador/ia.js usa «${modelo}»`);
    if (reserva && v?.reserva !== reserva) console.log(`aviso: tools/vigencia.json dice «${v?.reserva ?? 'nada'}» de reserva y narrador/ia.js usa «${reserva}»`);
  } catch { console.log('aviso: no pude leer tools/vigencia.json'); }
  let texto;
  if (archivo) texto = fs.readFileSync(archivo, 'utf8');
  else {
    try {
      const r = await fetch(URL_BAJAS, { signal: AbortSignal.timeout(20000) });
      if (r.status !== 200) { console.log(`aviso: la página de bajas respondió ${r.status}; no se pudo vigilar esta vez`); return 0; }
      texto = await r.text();
    } catch (e) { console.log(`aviso: sin red o sin respuesta (${e?.name ?? 'error'}); no se pudo vigilar esta vez`); return 0; }
  }
  const bajas = leerBajas(texto);
  if (bajas.length === 0) { console.log('aviso: no encontré ninguna fila de bajas en la página (¿cambió el formato?); no se pudo vigilar esta vez'); return 0; }
  const hit = bajas.find((b) => b.modelo === modelo);
  if (hit) {
    console.log(`MAL el modelo del juego («${modelo}») figura como dado de baja: cierra el ${hit.fecha}; reemplazo sugerido: ${hit.reemplazo}`);
    return 1;
  }
  const hitReserva = reserva ? bajas.find((b) => b.modelo === reserva) : null;
  if (hitReserva) {
    console.log(`MAL el modelo de reserva («${reserva}») figura como dado de baja: cierra el ${hitReserva.fecha}; reemplazo sugerido: ${hitReserva.reemplazo}`);
    return 1;
  }
  console.log(`ok «${modelo}»${reserva ? ` y su reserva «${reserva}»` : ''} no figuran entre las ${bajas.length} bajas anunciadas`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main());
