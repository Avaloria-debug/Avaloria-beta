// Mortalidad con órdenes pacíficas (H10, SOLO LECTURA: no cambia ningún valor del juego).
// Juega N partidas × T turnos con tres guiones pacíficos que se reparten entre las semillas y cuenta cuándo, dónde y a manos de quién muere el personaje.
//   node tools/mortalidad.mjs                       200 partidas × 300 turnos
//   node tools/mortalidad.mjs --partidas 20 --turnos 100 [--json]
// Es determinista: la misma corrida da exactamente la misma salida (semillas 1..N, sin reloj ni azar externo).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = process.env.RAIZ_MORTALIDAD ? path.resolve(process.env.RAIZ_MORTALIDAD) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = (p) => pathToFileURL(path.join(RAIZ, p)).href;
const arg = (nombre, defecto) => { const i = process.argv.indexOf(`--${nombre}`); return i >= 0 ? Number(process.argv[i + 1]) : defecto; };
export const GUIONES = {
  'mirar y caminar': ['miro alrededor', 'sigo caminando', 'examino el suelo', 'miro alrededor'],
  'descansar y esperar': ['descanso', 'espero', 'descanso'],
  'con comida y sueño': ['compro pan', 'como', 'duermo', 'miro alrededor'],
};

export async function medir({ partidas = 200, turnos = 300, ancho = 30 } = {}) {
  const { crearPartida, narrar } = await import(dir('narrador/index.js'));
  const { cargarAmpliadoNode, OPCIONES_AMPLIADO_PRODUCCION } = await import(dir('narrador/contenidoAmpliado.js'));
  const amp = await cargarAmpliadoNode(OPCIONES_AMPLIADO_PRODUCCION);
  const nombres = Object.keys(GUIONES);
  const r = { partidas, turnos, ancho, muertes: 0, excepciones: 0, causas: {}, escenas: {}, guiones: {}, ordenPrevia: {}, histograma: {} };
  for (const n of nombres) r.guiones[n] = { partidas: 0, muertes: 0 };
  for (let semilla = 1; semilla <= partidas; semilla++) {
    const nombre = nombres[semilla % nombres.length];
    const guion = GUIONES[nombre];
    r.guiones[nombre].partidas += 1;
    let e = crearPartida({ semilla });
    let previa = null; let t = 0;
    for (; t < turnos; t++) {
      const orden = guion[t % guion.length];
      let s;
      try { s = await narrar(e, { tipo: 'texto', texto: orden }, { ampliado: amp, densidad: 'normal' }); } catch { r.excepciones += 1; break; }
      e = s.estado; previa = orden;
      if (e.ext?.muerto) break;
    }
    if (e.ext?.muerto) {
      r.muertes += 1; r.guiones[nombre].muertes += 1;
      const causa = String(e.ext.muerto.causa ?? 'sin causa'); r.causas[causa] = (r.causas[causa] ?? 0) + 1;
      const escena = String(e.ext.muerto.escena ?? '?'); r.escenas[escena] = (r.escenas[escena] ?? 0) + 1;
      r.ordenPrevia[previa] = (r.ordenPrevia[previa] ?? 0) + 1;
      const tramo = `${Math.floor(t / ancho) * ancho + 1}–${Math.floor(t / ancho) * ancho + ancho}`;
      r.histograma[tramo] = (r.histograma[tramo] ?? 0) + 1;
    }
  }
  return r;
}

const ordenado = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await medir({ partidas: arg('partidas', 200), turnos: arg('turnos', 300) });
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r)); process.exit(0); }
  console.log(`mortalidad con órdenes pacíficas: ${r.muertes}/${r.partidas} partidas murieron antes del turno ${r.turnos + 1} (${((100 * r.muertes) / r.partidas).toFixed(1)} %); excepciones: ${r.excepciones}`);
  for (const [n, g] of Object.entries(r.guiones)) console.log(`  guion «${n}»: ${g.muertes}/${g.partidas}`);
  console.log('causas:'); for (const [k, v] of Object.entries(ordenado(r.causas))) console.log(`  ${String(v).padStart(4)}  ${k}`);
  console.log('escena de la muerte:'); for (const [k, v] of Object.entries(ordenado(r.escenas))) console.log(`  ${String(v).padStart(4)}  ${k}`);
  console.log('última orden antes de morir:'); for (const [k, v] of Object.entries(ordenado(r.ordenPrevia))) console.log(`  ${String(v).padStart(4)}  ${k}`);
  console.log(`histograma de turnos (tramos de ${r.ancho}):`);
  const max = Math.max(1, ...Object.values(r.histograma));
  for (let a = 0; a < r.turnos; a += r.ancho) { const k = `${a + 1}–${a + r.ancho}`; const v = r.histograma[k] ?? 0; console.log(`  ${k.padEnd(9)} ${String(v).padStart(4)} ${'#'.repeat(Math.round((30 * v) / max))}`); }
}
