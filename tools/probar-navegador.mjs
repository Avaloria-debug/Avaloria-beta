// Pruebas con navegador real (G9, aprobado el 02/12/2026): Chromium, Firefox y WebKit a 412×915 táctil.
//   npx playwright install --with-deps chromium firefox webkit     (una vez; lo hace el trabajo `navegador` del CI)
//   node tools/probar-navegador.mjs [chromium|firefox|webkit ...]   (sin argumentos: los tres)
// Construye _site en una carpeta temporal, lo sirve en http://127.0.0.1:<puerto>/Avaloria-beta/ (subruta, como GitHub Pages) y corre:
//   arranque sin errores de consola · nueva partida · texto libre · un botón · guardar y continuar · partida vieja ignorada ·
//   narrador sin WebGPU · almacenamiento bloqueado (localStorage lanza SecurityError: el juego arranca y la muerte muestra su resumen).
// Las capturas de cada falla van a $NAVEGADOR_CAPTURAS (por defecto una carpeta temporal del sistema, nunca el repo).
// Esto prueba las versiones ACTUALES de cada motor; no reemplaza al auditor de compatibilidad de G2, que protege el mínimo.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from '@playwright/test';
import { construir } from './construir.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SUBRUTA = '/Avaloria-beta/';
const MOTORES = { chromium, firefox, webkit };
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const CLAVE_PERSONAJE = 'personajeState';

export const SUBRUTA_PAGES = SUBRUTA;
export function servir(carpeta) {
  const servidor = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!url.startsWith(SUBRUTA)) { res.writeHead(404); res.end('fuera de la subruta'); return; }
    let ruta = path.join(carpeta, url.slice(SUBRUTA.length) || 'index.html');
    if (!ruta.startsWith(carpeta)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(ruta) && fs.statSync(ruta).isDirectory()) ruta = path.join(ruta, 'index.html');
    if (!fs.existsSync(ruta)) { res.writeHead(404); res.end('no existe'); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(ruta).pipe(res);
  });
  return new Promise((ok) => servidor.listen(0, '127.0.0.1', () => ok({ servidor, base: `http://127.0.0.1:${servidor.address().port}${SUBRUTA}` })));
}

const SIN_ALMACENAMIENTO = `for (const n of ['localStorage', 'sessionStorage']) { try { Object.defineProperty(window, n, { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }); } catch (_e) {} }`;
const SIN_WEBGPU = `try { Object.defineProperty(Navigator.prototype, 'gpu', { configurable: true, get() { return undefined; } }); } catch (_e) {}`;

async function nuevoContexto(navegador, nombre, extra = {}) {
  const contexto = await navegador.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: nombre !== 'firefox', locale: 'es-AR', serviceWorkers: 'block', ...extra });
  return contexto;
}

// Errores de consola y de página de una pestaña (el 404 de recursos opcionales no cuenta como error del juego).
function vigilar(pagina) {
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
  pagina.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404/.test(m.text())) errores.push(`console.error: ${m.text()}`); });
  return errores;
}

async function crearPersonaje(pagina, nombre = 'Tomás') {
  await pagina.locator('#btn-start:not([disabled])').click({ timeout: 30000 });
  await pagina.fill('#char-name', nombre);
  await pagina.locator('.trait').first().click();
  await pagina.click('#btn-begin-game');
  await pagina.waitForSelector('#game.active', { timeout: 15000 });
}

const textoDelChat = (pagina) => pagina.locator('#chat').innerText();

const PRUEBAS = {
  async arranque({ pagina, base, errores }) {
    await pagina.goto(base);
    await pagina.locator('#btn-start:not([disabled])').waitFor({ timeout: 30000 });
    await pagina.waitForTimeout(500);
    if (errores.length) throw new Error(`errores al arrancar: ${errores.join(' | ')}`);
  },
  async 'nueva partida'({ pagina, base, errores }) {
    await pagina.goto(base);
    await crearPersonaje(pagina);
    if (!(await textoDelChat(pagina)).trim()) throw new Error('el chat quedó vacío al empezar');
    if (errores.length) throw new Error(errores.join(' | '));
  },
  async 'texto libre'({ pagina, base, errores }) {
    await pagina.goto(base);
    await crearPersonaje(pagina);
    const antes = (await textoDelChat(pagina)).length;
    await pagina.fill('#input', 'miro alrededor');
    await pagina.click('#send-btn');
    await pagina.waitForFunction((n) => document.querySelector('#chat').innerText.length > n + 20 && !document.querySelector('#typing'), antes, { timeout: 20000 });
    if (errores.length) throw new Error(errores.join(' | '));
  },
  async 'un botón'({ pagina, base, errores }) {
    await pagina.goto(base);
    await crearPersonaje(pagina);
    const antes = (await textoDelChat(pagina)).length;
    const boton = pagina.locator('#quick-actions button:not([disabled])').first();
    await boton.waitFor({ timeout: 10000 });
    await boton.click();
    await pagina.waitForFunction((n) => document.querySelector('#chat').innerText.length > n + 20 && !document.querySelector('#typing'), antes, { timeout: 20000 });
    if (errores.length) throw new Error(errores.join(' | '));
  },
  async 'guardar y continuar'({ pagina, base, errores }) {
    await pagina.goto(base);
    await crearPersonaje(pagina, 'Guardada');
    await pagina.fill('#input', 'miro alrededor');
    await pagina.click('#send-btn');
    await pagina.waitForFunction(() => !document.querySelector('#typing') && document.querySelector('#chat').innerText.length > 60, null, { timeout: 20000 });
    await pagina.click('#btn-save-toggle');
    await pagina.click('#pitem-save');
    await pagina.reload();
    await pagina.locator('#btn-continue:not(.hidden):not([disabled])').click({ timeout: 30000 });
    await pagina.waitForSelector('#game.active', { timeout: 15000 });
    if (!(await textoDelChat(pagina)).trim()) throw new Error('al continuar el chat quedó vacío');
    if (errores.length) throw new Error(errores.join(' | '));
  },
  async 'partida vieja ignorada'({ contexto, pagina, base, errores }) {
    await contexto.addInitScript(({ c }) => { try { localStorage.setItem(c, JSON.stringify({ version: 1, vivo: true, personaje: { nombre: 'Vieja' }, estadoNarrador: { v: 'antiguo' } })); } catch (_e) { /* sin almacenamiento */ } }, { c: CLAVE_PERSONAJE });
    await pagina.goto(base);
    await pagina.locator('#btn-start:not([disabled])').waitFor({ timeout: 30000 });
    if (await pagina.locator('#btn-continue:not(.hidden)').count()) throw new Error('el juego ofrece continuar una partida de otra versión');
    if (errores.length) throw new Error(errores.join(' | '));
  },
  async 'narrador sin WebGPU'({ contexto, pagina, base, errores }) {
    await contexto.addInitScript(SIN_WEBGPU);
    await pagina.goto(base);
    await crearPersonaje(pagina);
    await pagina.fill('#input', 'miro alrededor');
    await pagina.click('#send-btn');
    await pagina.waitForFunction(() => !document.querySelector('#typing') && document.querySelector('#chat').innerText.length > 60, null, { timeout: 20000 });
    if (errores.length) throw new Error(errores.join(' | '));
  },
  async 'almacenamiento bloqueado'({ contexto, pagina, base, errores }) {
    await contexto.addInitScript(SIN_ALMACENAMIENTO);
    await pagina.goto(base);
    await crearPersonaje(pagina, 'Sin disco');
    await pagina.fill('#input', 'miro alrededor');
    await pagina.click('#send-btn');
    await pagina.waitForFunction(() => !document.querySelector('#typing') && document.querySelector('#chat').innerText.length > 60, null, { timeout: 20000 });
    // La muerte tiene que mostrar su resumen aunque no se pueda guardar nada.
    await pagina.evaluate(() => globalThis.handleDeath('Tu crónica terminó en el mercado.\n\nNadie te olvidó del todo.', { lugar: 'Mercado Circular', causaMuerte: 'a manos del azar' }));
    await pagina.waitForSelector('#death-overlay.open', { timeout: 6000 });
    if (!(await pagina.locator('#death-summary').innerText()).includes('crónica')) throw new Error('la muerte no mostró su resumen');
    if (errores.length) throw new Error(errores.join(' | '));
  },
};

async function main() {
  const pedidos = process.argv.slice(2).filter((a) => MOTORES[a]);
  const motores = pedidos.length ? pedidos : Object.keys(MOTORES);
  const capturas = process.env.NAVEGADOR_CAPTURAS ? path.resolve(process.env.NAVEGADOR_CAPTURAS) : fs.mkdtempSync(path.join(os.tmpdir(), 'avaloria-capturas-'));
  fs.mkdirSync(capturas, { recursive: true });
  const sitio = fs.mkdtempSync(path.join(os.tmpdir(), 'avaloria-sitio-'));
  construir({ raiz: RAIZ, salida: sitio });
  const { servidor, base } = await servir(sitio);
  let fallos = 0;
  try {
    for (const nombre of motores) {
      const navegador = await MOTORES[nombre].launch();
      for (const [prueba, fn] of Object.entries(PRUEBAS)) {
        const contexto = await nuevoContexto(navegador, nombre);
        const pagina = await contexto.newPage();
        const errores = vigilar(pagina);
        try { await fn({ contexto, pagina, base, errores }); console.log(`  ok  ${nombre}: ${prueba}`); } catch (e) {
          fallos += 1;
          console.log(`  MAL ${nombre}: ${prueba}: ${String(e.message ?? e).split('\n')[0].slice(0, 300)}`);
          try { await pagina.screenshot({ path: path.join(capturas, `${nombre}-${prueba.replace(/\W+/g, '-')}.png`) }); } catch { /* sin captura */ }
        }
        await contexto.close();
      }
      await navegador.close();
    }
  } finally { servidor.close(); fs.rmSync(sitio, { recursive: true, force: true }); }
  console.log(fallos ? `\n${fallos} prueba(s) con navegador fallaron; capturas en ${capturas}` : '\nTodas las pruebas con navegador pasaron.');
  process.exit(fallos ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
