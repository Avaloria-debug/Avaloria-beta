// Regla estática R5 + H1: el juego solo toca el almacenamiento del navegador por las funciones almacenLeer/almacenEscribir/almacenBorrar,
// que viven entre las marcas `// <almacen>` y `// </almacen>` del script de index.html; el resto del código usa narrador/almacen.js.
// Desde H1 se mira con las MISMAS reglas de ESLint que eslint.config.mjs (tools/almacen-reglas.mjs): encuentran el nombre suelto,
// `globalThis.x`, `window["x"]`, dentro de objetos y desestructurado, no solo el texto `localStorage.`.
// ESLint no mira el script embebido de index.html: por eso esta herramienta lo pasa con el bloque <almacen> en blanco.
//   node tools/regla-almacen.mjs   (sale con 1 si hay hallazgos)  ·  también la corre tools/verificar.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { REGLAS } from './almacen-reglas.mjs';

const RAIZ_DEFECTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MARCA_ABRE = '// <almacen>';
export const MARCA_CIERRA = '// </almacen>';
const MAX_LINEAS_ALMACEN = 20;
const rel = (raiz, f) => path.relative(raiz, f).split(path.sep).join('/');
const soloAlmacen = (r) => r.messages.filter((m) => /^no-restricted-/.test(m.ruleId ?? ''));

// Devuelve [{ archivo, linea, texto }] con cada acceso directo fuera de las marcas, y problemas de las marcas como { archivo, linea: 0, texto }.
export async function hallazgosAlmacen(raiz = RAIZ_DEFECTO) {
  const out = [];
  const eslint = new ESLint({
    cwd: raiz,
    overrideConfigFile: true,
    overrideConfig: [{ languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { window: 'readonly', globalThis: 'readonly', localStorage: 'readonly', sessionStorage: 'readonly' } }, rules: REGLAS }],
  });
  const lineas = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').split(/\r?\n/);
  const abre = lineas.flatMap((l, i) => (l.trim() === MARCA_ABRE ? [i] : []));
  const cierra = lineas.flatMap((l, i) => (l.trim() === MARCA_CIERRA ? [i] : []));
  const marcasOk = abre.length === 1 && cierra.length === 1 && cierra[0] > abre[0];
  if (!marcasOk) out.push({ archivo: 'index.html', linea: 0, texto: `las marcas ${MARCA_ABRE} y ${MARCA_CIERRA} deben aparecer una vez cada una, en ese orden` });
  else if (cierra[0] - abre[0] > MAX_LINEAS_ALMACEN) out.push({ archivo: 'index.html', linea: abre[0] + 1, texto: `el bloque de almacenamiento pasa de ${MAX_LINEAS_ALMACEN} líneas: solo van almacenLeer, almacenEscribir y almacenBorrar` });
  // Script de index.html con el bloque <almacen> en blanco (se conservan los saltos de línea: las líneas coinciden con las de la página).
  const iScript = lineas.findIndex((l) => /^<script>\s*$/.test(l));
  if (iScript >= 0) {
    const iFin = lineas.findIndex((l, i) => i > iScript && /^<\/script>\s*$/.test(l));
    const cuerpo = lineas.map((l, i) => (i <= iScript || (iFin >= 0 && i >= iFin) || (marcasOk && i > abre[0] && i < cierra[0]) ? '' : l));
    const [pagina] = await eslint.lintText(cuerpo.join('\n'), { filePath: path.join(raiz, 'index.html.script.js') });
    for (const m of soloAlmacen(pagina)) out.push({ archivo: 'index.html', linea: m.line, texto: (lineas[m.line - 1] ?? '').trim().slice(0, 120) });
  }
  // El resto del código del navegador: también lo marca `npx eslint .`; acá se repite para que la prueba G7 y verificar.mjs lo vean sin ESLint del repo.
  for (const d of ['js']) {
    if (!fs.existsSync(path.join(raiz, d))) continue;
    for (const r of await eslint.lintFiles([d])) for (const m of soloAlmacen(r)) out.push({ archivo: rel(raiz, r.filePath), linea: m.line, texto: (r.source ?? fs.readFileSync(r.filePath, 'utf8')).split(/\r?\n/)[m.line - 1]?.trim().slice(0, 120) ?? '' });
  }
  return out;
}

// El texto entre las marcas (para evaluarlo en node:vm en la prueba G7).
export function textoDelAlmacen(raiz = RAIZ_DEFECTO) {
  const t = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').split(/\r?\n/);
  const a = t.findIndex((l) => l.trim() === MARCA_ABRE), c = t.findIndex((l) => l.trim() === MARCA_CIERRA);
  return t.slice(a + 1, c).join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await hallazgosAlmacen(process.argv[2] ? path.resolve(process.argv[2]) : RAIZ_DEFECTO);
  for (const h of r) console.log(`  MAL ${h.archivo}:${h.linea} ${h.texto}`);
  console.log(r.length ? `regla-almacen: ${r.length} hallazgo(s)` : 'regla-almacen: sin accesos directos a localStorage/sessionStorage');
  process.exit(r.length ? 1 : 0);
}
