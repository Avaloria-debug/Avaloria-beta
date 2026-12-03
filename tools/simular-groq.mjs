// Simulador de Groq sobre el puente REAL (H3, R10): corre N turnos con http y reloj falsos y imprime un JSON.
//   node tools/simular-groq.mjs <modelo|sinred|reinicio|sincircuito|sinclave> [RAIZ_HOSTIL en el entorno]
// Lo usa la prueba H3 de runbook-narracion/verificar-narracion.mjs. No toca la red ni el almacenamiento real.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = process.env.RAIZ_HOSTIL ? path.resolve(process.env.RAIZ_HOSTIL) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const g = globalThis;
const memoria = new Map();
const almacen = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
const fijar = (n, v) => Object.defineProperty(g, n, { value: v, configurable: true, writable: true });
g.window = g;
fijar('location', new URL('https://usuario.github.io/Avaloria-beta/'));
fijar('navigator', { userAgent: 'x', deviceMemory: 4, gpu: undefined });
fijar('localStorage', almacen); fijar('sessionStorage', almacen);
g.fetch = async (u) => { const f = decodeURIComponent(new URL(u).pathname); if (!fs.existsSync(f)) return { ok: false, status: 404, json: async () => { throw new Error('404'); }, text: async () => '' }; const t = fs.readFileSync(f, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(t), text: async () => t }; };
await import(pathToFileURL(path.join(RAIZ, 'js/puente-narrador.js')).href);
const N = g.window.Narrador;
const { MODELOS } = await import(pathToFileURL(path.join(RAIZ, 'narrador/ia.js')).href);
const cortacircuito = await import(pathToFileURL(path.join(RAIZ, 'narrador/cortacircuito.js')).href);

const modo = process.argv[2];
let reloj = 1_700_000_000_000;
const circuito = cortacircuito.crearCortacircuito({ ahora: () => reloj });
const resp = (estado, cuerpo = {}) => async () => ({ ok: estado < 300, status: estado, headers: {}, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
const BUENA = resp(200, { choices: [{ message: { content: '«Eso no lo sé, forastero.»' }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 10 } });
const MODELO = resp(400, { error: { code: 'model_decommissioned', message: 'The model has been decommissioned and is no longer supported.' } });
const SIN_RED = async () => { throw new TypeError('Failed to fetch'); };
// `reserva`: Groq dio de baja solo el primer modelo; el de reserva contesta bien.
const SOLO_EL_PRIMERO = async (u, o) => (JSON.parse(o.body).model === MODELOS[0] ? MODELO(u, o) : BUENA(u, o));
const pedidosPorModelo = {};
let comportamiento = { reserva: SOLO_EL_PRIMERO, modelo: MODELO, sinred: SIN_RED, sincircuito: MODELO, reinicio: SIN_RED, sinclave: MODELO }[modo];
let pedidos = 0;
const http = (u, o) => { pedidos += 1; const m = JSON.parse(o.body).model; pedidosPorModelo[m] = (pedidosPorModelo[m] ?? 0) + 1; return comportamiento(u, o); };
const FRASES = ['zxqv plorn wk', 'blorf quam tiz', 'xyzzy plugh', 'qwop zint ruk', 'fnord vexa lim', 'trabu klene mo', 'ulrik vomt hes', 'prask doni ew', 'gliz mort aqui', 'honk drevu spa'];
const frase = (i) => (i < 0 ? 'miro alrededor' : `${FRASES[i % FRASES.length]} ${i}`);
const turnos = async (cuantos, desde = 0, opciones = {}) => {
  let e = estado; const out = [];
  for (let i = 0; i < cuantos; i++) { const r = await N.turno(e, { tipo: 'texto', texto: frase(desde + i) }, { groqKey: modo === 'sinclave' ? null : 'gsk_falsa', http, circuito, ...opciones }); e = r.estado; out.push(r.texto); }
  estado = e; return out;
};
// Partida con semilla fija: dos corridas dan exactamente los mismos textos.
const { crearPartida } = await import(pathToFileURL(path.join(RAIZ, 'narrador/index.js')).href);
const partidaNueva = () => { const e = crearPartida({ semilla: 'h3' }); return { ...e, jugador: { ...e.jugador, nombre: 'Tomás' } }; };
let estado = partidaNueva();
let n = 100;
// Sigue jugando turnos hasta que uno haga un pedido a Groq (no todos los turnos llegan a la IA); devuelve cuántos pedidos hizo.
const hastaPedido = async (comp, max = 12) => { if (comp) comportamiento = comp; const antes = pedidos; for (let k = 0; k < max && pedidos === antes; k++) { await turnos(2, n); n += 2; await turnos(1, -1); } return pedidos - antes; };
const salida = { modo };
if (modo === 'modelo' || modo === 'sinclave' || modo === 'reserva') {
  const textos = await turnos(20);
  salida.pedidos = pedidos; salida.textos = textos;
  if (modo === 'reserva') { salida.modelosUsados = Object.keys(pedidosPorModelo).map((m) => MODELOS.indexOf(m)); salida.pedidosPorModelo = Object.keys(pedidosPorModelo).map((m) => pedidosPorModelo[m]); salida.pausa = circuito.enPausa(); }
} else if (modo === 'sincircuito') {
  // el mismo caso con un cortacircuito que nunca pausa (para ver que la prueba ve el caso malo)
  const nunca = { enPausa: () => false, registrar() {}, estado: () => ({}) };
  const textos = await turnos(20, 0, { circuito: nunca });
  salida.pedidos = pedidos; salida.textos = textos;
} else if (modo === 'sinred') {
  await turnos(20); salida.tras20 = pedidos;
  const antesPausa = pedidos; await turnos(10, 20); salida.enPausa = pedidos - antesPausa;
  reloj += 5 * 60 * 1000 + 1000;
  salida.tras5min = await hastaPedido(); // un solo turno de prueba (2 pedidos: el reintento de red)
  salida.denuevoEnPausa = await hastaPedido(null, 6); // la prueba falló: otra pausa, ningún pedido más
  reloj += 5 * 60 * 1000 + 1000;
  estado = partidaNueva(); // en tantos turnos el personaje pudo morir (la muerte es el fin de la partida)
  salida.exito = await hastaPedido(BUENA); salida.pausaTrasExito = circuito.enPausa(); salida.seguidosTrasExito = circuito.estado().seguidos;
} else if (modo === 'reinicio') {
  // 2 turnos con pedido a Groq que fallan por red, uno que sale bien y 2 que fallan: nunca 3 seguidos → nunca pausa
  // (no todos los turnos llegan a Groq: se sigue hasta que uno hace un pedido)
  salida.pedidosPorTurnoConGroq = [];
  for (const c of [SIN_RED, SIN_RED, BUENA, SIN_RED, SIN_RED]) salida.pedidosPorTurnoConGroq.push(await hastaPedido(c));
  salida.pausa = circuito.enPausa(); salida.seguidos = circuito.estado().seguidos;
}
console.log(JSON.stringify(salida));
