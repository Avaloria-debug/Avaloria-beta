// Auditor de compatibilidad: CALCULA si el código necesita algo más nuevo que el navegador mínimo de tools/navegador-minimo.json (R1, R2).
//   node tools/compat-navegador.mjs        (sale con 1 ante cualquier hallazgo que no esté en `ignorar` ni en `conocidos`)
// Cuatro comprobaciones: (a) JavaScript con eslint-plugin-compat; (b) CSS con doiuse; (c) colores modernos sin respaldo; (d) svh/dvh/lvh sin `vh` antes.
// Necesita `npm ci` (eslint, eslint-plugin-compat, doiuse y postcss).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ_DEFECTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODERNO = /\b(oklch|oklab|lch|lab|color-mix|color)\(/i;
const DINAMICA = /\d(svh|dvh|lvh)\b/i;
const CON_VH = /\dvh\b/i;

export function listaNavegadores(min) {
  return [`chrome >= ${min.chrome}`, `edge >= ${min.edge}`, `safari >= ${min.safari}`, `ios_saf >= ${min.ios}`, `firefox >= ${min.firefox}`];
}

// Reglas propias de CSS: reciben el CSS ya sin los bloques @supports y devuelven [{ regla, detalle, linea }].
export function hallazgosCss(root) {
  const out = [];
  root.walkDecls((d) => {
    const linea = d.source?.start?.line;
    if (MODERNO.test(d.value)) {
      if (d.prop.startsWith('--')) { out.push({ regla: 'colores-modernos-sin-respaldo', detalle: `${d.prop}: propiedad personalizada fuera de @supports`, linea }); return; }
      let tiene = false;
      for (let n = d.prev(); n; n = n.prev()) if (n.type === 'decl' && n.prop === d.prop && !MODERNO.test(n.value)) { tiene = true; break; }
      if (!tiene) out.push({ regla: 'colores-modernos-sin-respaldo', detalle: `${d.prop}: sin declaración de respaldo antes`, linea });
    }
    if (DINAMICA.test(d.value)) {
      let tiene = false;
      for (let n = d.prev(); n; n = n.prev()) if (n.type === 'decl' && n.prop === d.prop && CON_VH.test(n.value)) { tiene = true; break; }
      if (!tiene) out.push({ regla: 'unidades-dinamicas-sin-vh', detalle: `${d.prop}: svh/dvh/lvh sin \`vh\` antes`, linea });
    }
  });
  return out;
}

const leer = (p) => fs.readFileSync(p, 'utf8');
const extraer = (html, etiqueta) => [...html.matchAll(new RegExp(`<${etiqueta}(?:\\s[^>]*)?>([\\s\\S]*?)</${etiqueta}>`, 'gi'))].map((m) => m[1]);

// Devuelve { hallazgos: [{ regla, detalle, linea? }], conocidos, problemas: [texto] }. `hallazgos` ya descuenta `ignorar`.
export async function auditar(raiz = RAIZ_DEFECTO) {
  const { ESLint } = await import('eslint');
  const compat = (await import('eslint-plugin-compat')).default;
  const postcss = (await import('postcss')).default;
  const doiuse = (await import('doiuse')).default;
  const min = JSON.parse(leer(path.join(raiz, 'tools/navegador-minimo.json')));
  const navegadores = listaNavegadores(min);
  const hallazgos = [];

  // (a) JavaScript
  const eslint = new ESLint({
    cwd: raiz,
    overrideConfigFile: true,
    overrideConfig: [
      compat.configs['flat/recommended'],
      { linterOptions: { reportUnusedDisableDirectives: 'off' }, languageOptions: { ecmaVersion: 2022, sourceType: 'module' }, settings: { browsers: navegadores }, rules: { 'compat/compat': 'error' } },
    ],
  });
  const resultados = await eslint.lintFiles(['narrador', 'js', 'core', 'sw.js'].filter((f) => fs.existsSync(path.join(raiz, f))));
  const html = leer(path.join(raiz, 'index.html'));
  const scripts = extraer(html, 'script');
  for (let i = 0; i < scripts.length; i++) resultados.push(...await eslint.lintText(scripts[i], { filePath: path.join(raiz, `index.html.script${i}.js`) }));
  for (const r of resultados) for (const m of r.messages) if (m.fatal || m.ruleId === 'compat/compat') hallazgos.push({ regla: m.ruleId ? `js:${m.ruleId}` : 'js:sintaxis', detalle: `${path.relative(raiz, r.filePath)}:${m.line} ${m.message}`, linea: m.line });

  // (b)–(d) CSS del <style> de index.html, sin los bloques @supports
  const css = extraer(html, 'style').join('\n');
  const root = postcss.parse(css);
  root.walkAtRules('supports', (r) => r.remove());
  const ignorar = new Set((min.ignorar ?? []).map((x) => x.id));
  const usos = [];
  await postcss([doiuse({ browsers: navegadores, onFeatureUsage: (u) => usos.push(u) })]).process(root.toString(), { from: undefined });
  for (const u of usos) if (!ignorar.has(u.feature)) hallazgos.push({ regla: `css:${u.feature}`, detalle: u.message, linea: u.usage?.source?.start?.line });
  hallazgos.push(...hallazgosCss(root));

  // Deudas conocidas: vencen solas.
  const problemas = [];
  const planRuta = path.join(raiz, 'runbook-narracion/PLAN.json');
  const plan = fs.existsSync(planRuta) ? JSON.parse(leer(planRuta)) : { pasos: [] };
  const restantes = [];
  const conteo = {};
  for (const h of hallazgos) conteo[h.regla] = (conteo[h.regla] ?? 0) + 1;
  const conocidos = Object.fromEntries((min.conocidos ?? []).map((c) => [c.regla, conteo[c.regla] ?? 0]));
  for (const c of min.conocidos ?? []) {
    const n = conteo[c.regla] ?? 0;
    const vencido = plan.pasos.some((p) => p.id === c.hasta && p.hecho);
    if (n > 0 && vencido) problemas.push(`deuda vencida: «${c.regla}» tiene ${n} hallazgo(s) y ${c.hasta} ya está hecho`);
    if (n === 0) problemas.push(`quitá el conocido «${c.regla}» de navegador-minimo.json: ya no hay hallazgos`);
  }
  const nombres = new Set((min.conocidos ?? []).map((c) => c.regla));
  for (const h of hallazgos) if (!nombres.has(h.regla)) restantes.push(h);
  return { hallazgos: restantes, conocidos, problemas };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await auditar(process.argv[2] ? path.resolve(process.argv[2]) : RAIZ_DEFECTO);
  for (const h of r.hallazgos) console.log(`  MAL ${h.regla}: ${h.detalle}`);
  for (const p of r.problemas) console.log(`  MAL ${p}`);
  const deudas = Object.entries(r.conocidos).map(([k, n]) => `${k}: ${n}`).join(', ');
  console.log(`compat-navegador: ${r.hallazgos.length} hallazgo(s)${deudas ? `; deudas conocidas → ${deudas}` : ''}`);
  process.exit(r.hallazgos.length === 0 && r.problemas.length === 0 ? 0 : 1);
}
