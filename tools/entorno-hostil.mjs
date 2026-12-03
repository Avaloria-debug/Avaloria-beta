// Entorno hostil (H1, R10): carga el puente del narrador (el código REAL del juego) en un proceso nuevo por escenario, con una falla
// del navegador distinta cada vez, y comprueba que el narrador carga, que `autoActivar` no lanza y que un turno y un guardado/carga funcionan.
//   node tools/entorno-hostil.mjs            → corre todos los escenarios; sale con 1 si alguno falla (lo corre tools/verificar.mjs, paso 8)
//   node tools/entorno-hostil.mjs "<nombre>" → un solo escenario (lo que usa el modo anterior)
//   node tools/entorno-hostil.mjs --lista    → imprime los nombres
//   RAIZ_HOSTIL=<carpeta> node tools/entorno-hostil.mjs → corre contra otra copia del repo (la usa la prueba H1 con el caso malo sembrado)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = process.env.RAIZ_HOSTIL ? path.resolve(process.env.RAIZ_HOSTIL) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const g = globalThis;
const seguridad = (m) => { const e = new Error(m); e.name = 'SecurityError'; return e; };
const cupo = () => { const e = new Error('quota'); e.name = 'QuotaExceededError'; return e; };
const memoria = new Map();
const sano = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
const fijar = (nombre, valor) => Object.defineProperty(g, nombre, { value: valor, configurable: true, writable: true });
const lanza = (nombre) => Object.defineProperty(g, nombre, { get() { throw seguridad('Access is denied for this document.'); }, configurable: true });
const respuestaFetch = (estado, cuerpo) => async () => ({ ok: estado >= 200 && estado < 300, status: estado, json: async () => cuerpo(), text: async () => '<html>' });

const ESCENARIOS = {
  'sin fallas (control)': () => fijar('localStorage', sano),
  'acceso a localStorage lanza': () => lanza('localStorage'),
  'métodos de localStorage lanzan': () => fijar('localStorage', { getItem() { throw seguridad('denied'); }, setItem() { throw seguridad('denied'); }, removeItem() { throw seguridad('denied'); } }),
  'localStorage lleno': () => fijar('localStorage', { getItem: () => null, setItem() { throw cupo(); }, removeItem() {} }),
  'sin localStorage (undefined)': () => fijar('localStorage', undefined),
  'acceso a sessionStorage lanza': () => { fijar('localStorage', sano); lanza('sessionStorage'); },
  'fetch rechaza (sin red)': () => { fijar('localStorage', sano); g.fetch = async () => { throw new TypeError('Failed to fetch'); }; },
  'fetch devuelve 404': () => { fijar('localStorage', sano); g.fetch = respuestaFetch(404, () => { throw new Error('404'); }); },
  'fetch devuelve JSON roto': () => { fijar('localStorage', sano); g.fetch = respuestaFetch(200, () => { throw new SyntaxError('Unexpected token <'); }); },
  'navigator sin campos': () => { fijar('localStorage', sano); fijar('navigator', {}); },
  'sin navigator': () => { fijar('localStorage', sano); fijar('navigator', undefined); },
  'location con parámetros raros': () => { fijar('localStorage', sano); fijar('location', new URL('https://x.github.io/Avaloria-beta/?ia=%E0%A4%A&modelo=__proto__&x[]=1#%')); },
  'WebGPU presente pero falla': () => { fijar('localStorage', sano); fijar('navigator', { userAgent: 'x', deviceMemory: 8, gpu: { requestAdapter: async () => { throw new Error('GPU perdida'); } } }); },
  'Narrador ya definido': () => { fijar('localStorage', sano); g.Narrador = { viejo: true }; },
};

async function unEscenario(nombre) {
  g.window = g;
  fijar('location', new URL('https://usuario.github.io/Avaloria-beta/'));
  fijar('navigator', { userAgent: 'x', deviceMemory: 4, gpu: undefined });
  fijar('sessionStorage', sano);
  // fetch de archivos locales: el puente lee modelo-manifest.json y el contenido ampliado por URL de archivo
  g.fetch = async (u) => { const f = decodeURIComponent(new URL(u).pathname); if (!fs.existsSync(f)) return { ok: false, status: 404, json: async () => { throw new Error('404'); }, text: async () => '' }; const t = fs.readFileSync(f, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(t), text: async () => t }; };
  ESCENARIOS[nombre]();
  let paso = 'cargar el puente';
  try {
    await import(pathToFileURL(path.join(RAIZ, 'js/puente-narrador.js')).href);
    const N = g.window.Narrador;
    paso = 'autoActivar'; await N.ia.autoActivar();
    paso = 'nueva partida'; const e0 = N.nueva('Tomás');
    paso = 'un turno'; const r = await N.turno(e0, { tipo: 'texto', texto: 'miro alrededor' });
    if (typeof r?.texto !== 'string') throw new Error('el turno no devolvió texto');
    paso = 'cargar la partida guardada'; N.cargar(JSON.stringify(r.estado));
    paso = 'exportar e importar la partida (H5)';
    const arch = N.partida.armar({ personaje: { version: 2, vivo: true, personaje: { nombre: 'Tomás', rasgos: [] }, estadoNarrador: r.estado, chatLog: [], escenaActual: 'ciudad' }, mundo: { version: 2, vidasAnteriores: [], ultimaVida: 0 }, ranura: null, saveVersion: 2 });
    if (!N.partida.leer(arch, { saveVersion: 2 }).ok) throw new Error('la partida exportada no se pudo importar');
    console.log('OK');
  } catch (e) { console.log(`FALLA al ${paso}: ${e.name}: ${String(e.message).slice(0, 80)}`); }
}

const arg = process.argv[2];
if (arg === '--lista') console.log(Object.keys(ESCENARIOS).join('\n'));
else if (arg) await unEscenario(arg);
else {
  let malos = 0;
  for (const nombre of Object.keys(ESCENARIOS)) {
    const r = spawnSync('node', [fileURLToPath(import.meta.url), nombre], { cwd: RAIZ, encoding: 'utf8', timeout: 60000, env: process.env });
    const linea = (r.stdout.trim().split('\n').pop() || `sin salida (${r.stderr.slice(0, 80)})`);
    if (linea !== 'OK') malos++;
    console.log(`${linea === 'OK' ? 'ok  ' : 'MAL '} ${nombre}${linea === 'OK' ? '' : ` → ${linea}`}`);
  }
  console.log(malos ? `${malos} escenario(s) fallan` : 'todos los escenarios pasan');
  process.exit(malos ? 1 : 0);
}
