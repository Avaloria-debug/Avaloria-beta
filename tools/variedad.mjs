// Variedad de las frases largas (H9): qué parte de las frases de 20 caracteres o más se repite dentro de una misma partida.
// 40 partidas × 100 turnos con 12 órdenes que se alternan (semillas 1..40: determinista). Convertida de la referencia de la auditoría (29/11/2026).
//   node tools/variedad.mjs            imprime el porcentaje y las 10 frases más repetidas
//   node tools/variedad.mjs --json     una línea JSON (la usa la prueba H9)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = process.env.RAIZ_VARIEDAD ? path.resolve(process.env.RAIZ_VARIEDAD) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = (p) => pathToFileURL(path.join(RAIZ, p)).href;
export const ORDENES = ['miro alrededor', 'hablo con Maren', 'compro pan', 'voy al camino del norte', 'voy a la posada', 'examino el lugar', 'saludo a Serel', 'pregunto por el camino', 'espero un rato', 'hablo con Naela', 'recorro el mercado', 'voy al mercado'];

export async function medir({ partidas = 40, turnos = 100, top = 10 } = {}) {
  const { crearPartida, narrar } = await import(dir('narrador/index.js'));
  const { cargarAmpliadoNode, OPCIONES_AMPLIADO_PRODUCCION } = await import(dir('narrador/contenidoAmpliado.js'));
  const amp = await cargarAmpliadoNode(OPCIONES_AMPLIADO_PRODUCCION);
  const cuenta = new Map();
  let total = 0; let repetidas = 0; let sinResolver = 0;
  for (let semilla = 1; semilla <= partidas; semilla++) {
    let e = crearPartida({ semilla });
    const vistas = new Set();
    for (let t = 0; t < turnos; t++) {
      const r = await narrar(e, { tipo: 'texto', texto: ORDENES[(t * 5 + semilla) % ORDENES.length] }, { ampliado: amp, densidad: 'normal' });
      e = r.estado;
      if (/undefined|\{[a-z_]+\}/.test(r.texto)) sinResolver += 1;
      for (const f of r.texto.split(/(?<=[.!?])\s+/)) { if (f.length < 20) continue; total++; if (vistas.has(f)) { repetidas++; cuenta.set(f, (cuenta.get(f) ?? 0) + 1); } vistas.add(f); }
      if (e.ext?.muerto) break;
    }
  }
  return { partidas, turnos, total, repetidas, porcentaje: Math.round((10000 * repetidas) / total) / 100, sinResolver, top: [...cuenta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top).map(([frase, veces]) => ({ frase, veces })) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await medir();
  if (process.argv.includes('--json')) console.log(JSON.stringify(r));
  else {
    console.log(`frases largas repetidas dentro de una misma partida: ${r.repetidas}/${r.total} (${r.porcentaje.toFixed(1)} %); turnos con «undefined» o llaves sin resolver: ${r.sinResolver}`);
    for (const { frase, veces } of r.top) console.log(`  ${veces}×  ${JSON.stringify(frase.slice(0, 90))}`);
  }
}
