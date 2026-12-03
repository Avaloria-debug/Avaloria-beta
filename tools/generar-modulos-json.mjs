// Genera un módulo JS al lado de cada JSON que el código importa como `<nombre>.json.js`. Así el juego evita
// `import … with { type: 'json' }`, que exigiría Chrome 123 / iOS 17.2 / Firefox 138 y NO es un requisito del juego
// (el navegador mínimo vigente está en tools/navegador-minimo.json). Uso (desde la raíz del repo):
//   node tools/generar-modulos-json.mjs              escribe/actualiza los módulos
//   node tools/generar-modulos-json.mjs --verificar  falla si alguno falta, está desactualizado o quedó sin usar
// Qué JSON se generan: los que algún archivo de narrador/, js/ o core/ importa como `…/x.json.js`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CARPETAS = ['narrador', 'js', 'core'];
const RE = /from\s+['"]([^'"]+\.json)\.js['"]/g;

function archivosJs(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) archivosJs(p, out);
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

function recorrerTodo(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) recorrerTodo(p, out);
    else out.push(p);
  }
  return out;
}

/** @returns {Map<string, string[]>} ruta absoluta del JSON → archivos que lo importan */
export function jsonImportados(raiz = RAIZ) {
  const mapa = new Map();
  for (const c of CARPETAS) {
    const dir = path.join(raiz, c);
    if (!fs.existsSync(dir)) continue;
    for (const f of archivosJs(dir)) {
      if (f.endsWith('.json.js')) continue;
      for (const m of fs.readFileSync(f, 'utf8').matchAll(RE)) {
        const json = path.resolve(path.dirname(f), m[1]);
        mapa.set(json, [...(mapa.get(json) ?? []), path.relative(raiz, f).split(path.sep).join('/')]);
      }
    }
  }
  return mapa;
}

export function contenidoModulo(rutaJson, raiz = RAIZ) {
  const datos = JSON.parse(fs.readFileSync(rutaJson, 'utf8'));
  const rel = path.relative(raiz, rutaJson).split(path.sep).join('/');
  return `// GENERADO, no editar: lo escribe tools/generar-modulos-json.mjs a partir de ${rel}.\n// Editá el JSON y corré \`node tools/generar-modulos-json.mjs\`.\nexport default ${JSON.stringify(datos)};\n`;
}

export function generar({ raiz = RAIZ, verificar = false } = {}) {
  const problemas = [];
  const esperados = new Set();
  const importados = jsonImportados(raiz);
  for (const [json] of importados) {
    const modulo = `${json}.js`;
    esperados.add(modulo);
    const rel = path.relative(raiz, modulo).split(path.sep).join('/');
    if (!fs.existsSync(json)) { problemas.push(`falta el JSON de origen de ${rel}`); continue; }
    const nuevo = contenidoModulo(json, raiz);
    const actual = fs.existsSync(modulo) ? fs.readFileSync(modulo, 'utf8') : null;
    // En --verificar se ignoran los saltos de línea de Windows (CRLF): git con autocrlf los agrega y no son un cambio de contenido (G5).
    if (actual === nuevo || (verificar && actual !== null && actual.replace(/\r\n/g, '\n') === nuevo)) continue;
    if (verificar) problemas.push(`${rel} ${actual === null ? 'no existe' : 'está desactualizado'}`);
    else fs.writeFileSync(modulo, nuevo);
  }
  // Módulos generados que ya nadie importa (en data/).
  const dirData = path.join(raiz, 'data');
  if (fs.existsSync(dirData)) {
    for (const f of recorrerTodo(dirData)) {
      if (f.endsWith('.json.js') && !esperados.has(f)) {
        const rel = path.relative(raiz, f).split(path.sep).join('/');
        if (verificar) problemas.push(`${rel} no lo importa nadie`);
        else fs.rmSync(f);
      }
    }
  }
  return { modulos: [...esperados].map((f) => path.relative(raiz, f).split(path.sep).join('/')).sort(), importados, problemas };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const verificar = process.argv.includes('--verificar');
  const r = generar({ verificar });
  if (verificar) {
    if (r.problemas.length) { for (const p of r.problemas) console.log(`  MAL ${p}`); console.log('Corré: node tools/generar-modulos-json.mjs'); process.exit(1); }
    console.log(`  ok  ${r.modulos.length} módulos JSON al día`);
  } else {
    for (const p of r.problemas) console.log(`  MAL ${p}`);
    console.log(`generados ${r.modulos.length} módulos: ${r.modulos.join(', ')}`);
    process.exit(r.problemas.length ? 1 : 0);
  }
}
