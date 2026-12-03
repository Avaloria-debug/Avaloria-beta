// P2 · Auditoría de menciones: sustantivos que el texto del narrador nombra (t39, t02, t13) y que NO son focos
// examinables (alias de t30/t32/fijos). Solo informe: escribe runbook-narracion/MENCIONES.md y no corrige nada.
//   node tools/auditar-menciones.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AMP = path.join(RAIZ, 'data/contenido/ampliado');
const leer = (f) => JSON.parse(fs.readFileSync(path.join(AMP, f), 'utf8'));
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const singular = (w) => (w.length > 4 && w.endsWith('es') && !/[aeiou]es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);

// 1) Todo lo que el jugador puede seguir/mirar: alias de focos (t30, t32) y focos fijos por escena.
const alias = new Set();
const sumarAlias = (l) => (l ?? []).forEach((a) => norm(String(a)).split(/\s+/).forEach((p) => alias.add(singular(p))));
const t30 = leer('t30-focos.json');
for (const f of Object.values({ ...t30.focos, ...leer('t32-focos2.json').focos })) sumarAlias(f.alias);
for (const fs_ of Object.values(t30.fijos ?? {})) for (const f of Object.values(fs_)) sumarAlias(f.alias);

// 2) Sustantivos candidatos: la palabra que sigue a un artículo en las líneas de t39, t02 y t13.
const FUENTES = ['t39-narracion.json', 't02-ambiente.json', 't13-ambiente2.json'];
const NO_SUSTANTIVO = new Set(['mismo', 'misma', 'otro', 'otra', 'poco', 'tal', 'primer', 'primera', 'ultimo', 'ultima', 'resto', 'vez', 'cada', 'uno', 'una', 'dia', 'noche', 'tarde', 'manana', 'madrugada', 'hora', 'rato', 'lado', 'fondo', 'medio', 'gente', 'cosa', 'ciudad', 'lugar', 'aire', 'silencio', 'luz', 'sombra', 'mundo']);
const cuentas = new Map();
function ver(texto, fuente) {
  for (const m of texto.matchAll(/\b(?:el|la|los|las|un|una|unos|unas)\s+([a-záéíóúüñ]{4,})/gi)) {
    const w = singular(norm(m[1]));
    if (alias.has(w) || NO_SUSTANTIVO.has(w) || /(mente|ando|endo|ado|ido)$/.test(w)) continue;
    const c = cuentas.get(w) ?? { n: 0, fuentes: new Set(), ej: texto };
    c.n += 1; c.fuentes.add(fuente); cuentas.set(w, c);
  }
}
const recorrer = (v, fuente) => {
  if (typeof v === 'string') { if (v.includes(' ')) ver(v, fuente); } else if (Array.isArray(v)) v.forEach((x) => recorrer(x, fuente));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'c' && k !== 'nota' && k !== 'tanda' && k !== 'estado') recorrer(x, fuente);
};
for (const f of FUENTES) recorrer(leer(f), f.split('-')[0]);

const filas = [...cuentas.entries()].filter(([, c]) => c.n >= 2).sort((a, b) => b[1].n - a[1].n).slice(0, 80);
const md = [
  '# Menciones sin foco (informe, NO corregir: A APROBAR)',
  '',
  `Sustantivos que aparecen en t39, t02 y t13 (palabra tras un artículo, al menos 2 veces) y que no son alias de ningún foco (t30/t32/fijos). Alias de foco conocidos: ${alias.size}.`,
  'Heurística sin análisis gramatical: puede incluir adjetivos o falsos positivos. Cada fila es una candidata para decidir si merece su camino propio.',
  '',
  '| Palabra | Veces | Archivos | Ejemplo |',
  '|---|---|---|---|',
  ...filas.map(([w, c]) => `| ${w} | ${c.n} | ${[...c.fuentes].join(', ')} | ${c.ej.replace(/\|/g, '/').slice(0, 90)} |`),
  '',
].join('\n');
fs.writeFileSync(path.join(RAIZ, 'runbook-narracion/MENCIONES.md'), md);
console.log(`menciones sin foco: ${filas.length} candidatas → runbook-narracion/MENCIONES.md`);
