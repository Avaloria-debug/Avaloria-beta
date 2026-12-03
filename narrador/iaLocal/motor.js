// Fase 5 (R3): IA local con la misma forma de respuesta que pedirRespuestaIA (ia.js).
// SIN VERIFICAR: API de WebLLM (CreateMLCEngine, chat.completions.create, unload, enable_thinking) y WebGPU.
import { validarSalida, validarContraTurno, fuegoSinEvento, estimarTokens, ErrorDeContexto, SIN_IA, MOTIVOS_IA, MOTIVOS_SALIDA } from '../ia.js';
import { armarMensajesLocal } from './contexto.js';
import { marcarCarga, limpiarCarga, UMBRALES_TOK_S } from './capacidad.js';

export const MAX_TOKENS_SALIDA_LOCAL = 100;
export const TEMPERATURA_LOCAL = 0.6;
export const ESPERA_MS = Object.freeze({ 'local-pc': 8000, 'local-movil': 20000 });
export const ESPERA_ESTILO_MS = Object.freeze({ 'local-pc': 6000, 'local-movil': 12000 }); // C2: si no llega a tiempo sale el borrador; sin esperas largas
export const MOTIVOS_LOCAL = Object.freeze({ NO_LISTO: 'local_no_listo', TIEMPO: 'local_tiempo', ERROR: 'local_error', CARGA: 'local_carga', OCUPADO: 'local_ocupado' });
export const LIBERAR_OCUPADO_MS = 60000; // E3: tope de vida del candado si el motor no devuelve la generación vencida

/** Quita bloques <think>…</think> (y un <think> sin cerrar) de modelos con modo pensamiento. */
export function limpiarPensamiento(t) {
  return String(t ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/i, '').trim();
}

/** Candidatos en orden según el nivel: móvil primero en local-movil, principal en local-pc; luego respaldo. */
export function candidatos(manifest, nivel) {
  const m = manifest ?? {};
  const base = nivel === 'local-movil' ? [m.movil, m.principal] : [m.principal, m.movil];
  const vistos = new Set();
  return [...base, ...(m.respaldo ?? [])].filter((c) => c?.modeloId && !vistos.has(c.modeloId) && vistos.add(c.modeloId));
}

/** Fábrica por defecto: import() dinámico de WebLLM. Única importación https. SIN VERIFICAR. */
async function fabricaWebLLM(modelo, { origen, alProgreso } = {}) {
  const webllm = await import(/* @vite-ignore */ origen);
  const motor = await webllm.CreateMLCEngine(modelo.modeloId, { initProgressCallback: alProgreso });
  return {
    async generar(mensajes, { maxTokens, temperatura, piensa }) {
      const r = await motor.chat.completions.create({
        messages: mensajes, max_tokens: maxTokens, temperature: temperatura,
        ...(piensa ? { extra_body: { enable_thinking: false } } : {}),
      });
      return { texto: r?.choices?.[0]?.message?.content ?? '', salida: r?.usage?.completion_tokens ?? null };
    },
    async descargar() { await motor.unload?.(); },
  };
}

const esperarReal = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {{ manifest:object, nivel?:string, motorFactory?:Function, env?:object, esperar?:Function, ahora?:Function, alProgreso?:Function }} o
 */
export function crearIaLocal({ manifest, nivel = 'local-pc', motorFactory = fabricaWebLLM, env = {}, esperar = esperarReal, ahora = () => Date.now(), alProgreso = null } = {}) {
  let motor = null;
  let modelo = null;
  let estado = 'apagada';
  let ocupado = false; // D4/E3: candado único: hay una generación (la vencida sigue corriendo) en el motor
  let numeroGen = 0; // E3: la generación que lo tomó; una vieja no libera un candado ajeno
  let desdeGen = 0;
  /** Toma el candado (devuelve su número) o null si el motor sigue ocupado. Se libera solo tras LIBERAR_OCUPADO_MS. */
  function tomarCandado() {
    if (ocupado && ahora() - desdeGen >= LIBERAR_OCUPADO_MS) ocupado = false;
    if (ocupado) return null;
    ocupado = true; desdeGen = ahora();
    return ++numeroGen;
  }
  const soltarCandado = (n) => { if (n === numeroGen) ocupado = false; };
  /** Corre una generación bajo el candado ya tomado; lo suelta al terminar (salvo que otra lo haya tomado después). */
  function correr(n, mensajes, opciones) {
    const p = (async () => motor.generar(mensajes, opciones))();
    p.then(() => soltarCandado(n), () => soltarCandado(n));
    return p;
  }
  const espera = ESPERA_MS[nivel] ?? ESPERA_MS['local-pc'];
  const umbral = nivel === 'local-movil' ? UMBRALES_TOK_S.movil : UMBRALES_TOK_S.pc;
  const conTiempo = (p) => Promise.race([p, esperar(espera).then(() => { throw Object.assign(new Error('tiempo'), { tiempo: true }); })]);

  async function cargar() {
    if (motor) return true;
    estado = 'cargando';
    marcarCarga(env);
    for (const c of candidatos(manifest, nivel)) {
      try {
        const m = await motorFactory(c, { origen: manifest?.motor?.origen, alProgreso });
        // Medición de velocidad con una generación corta.
        const t0 = ahora();
        const r = await conTiempo(m.generar([{ role: 'user', content: 'Hola.' }], { maxTokens: 16, temperatura: TEMPERATURA_LOCAL, piensa: c.piensa }));
        const seg = Math.max((ahora() - t0) / 1000, 1e-3);
        const tok = Number.isFinite(r?.salida) ? r.salida : estimarTokens(r?.texto);
        if (tok / seg < umbral) { await m.descargar?.(); continue; }
        motor = m; modelo = c; estado = 'lista';
        limpiarCarga(env);
        return true;
      } catch { /* siguiente candidato */ }
    }
    limpiarCarga(env);
    estado = 'fallida';
    return false;
  }

  async function pedir({ contexto } = {}) {
    const vacio = { entrada: 0, salida: 0, total: 0, fuente: 'estimacion' };
    if (!motor) return { ok: false, error: SIN_IA, motivo: MOTIVOS_LOCAL.NO_LISTO, texto: null, tokens: vacio, reintentos: 0 };
    let m;
    try { m = armarMensajesLocal(contexto); } catch (e) {
      if (!(e instanceof ErrorDeContexto)) throw e;
      return { ok: false, error: null, motivo: MOTIVOS_IA.CONTEXTO_LARGO, texto: null, tokens: { ...vacio, entrada: e.tokens, total: e.tokens }, reintentos: 0 };
    }
    const tokens = (s) => ({ entrada: m.tokens, salida: s, total: m.tokens + s, fuente: 'estimacion' });
    const n = tomarCandado();
    if (n === null) return { ok: false, error: null, motivo: MOTIVOS_LOCAL.OCUPADO, texto: null, tokens: tokens(0), reintentos: 0 };
    let crudo;
    try {
      crudo = await conTiempo(correr(n, m.mensajes, { maxTokens: MAX_TOKENS_SALIDA_LOCAL, temperatura: TEMPERATURA_LOCAL, piensa: modelo.piensa }));
    } catch (e) {
      return { ok: false, error: null, motivo: e?.tiempo ? MOTIVOS_LOCAL.TIEMPO : MOTIVOS_LOCAL.ERROR, texto: null, tokens: tokens(0), reintentos: 0 };
    }
    const texto = limpiarPensamiento(typeof crudo?.texto === 'string' ? crudo.texto : '');
    const v = validarSalida(texto);
    const t = tokens(estimarTokens(texto));
    if (!v.ok) return { ok: false, error: null, motivo: MOTIVOS_IA.SALIDA_INVALIDA, detalle: v.motivo, texto: null, tokens: t, reintentos: 0 };
    if (fuegoSinEvento(v.texto, contexto?.eventosIds)) return { ok: false, error: null, motivo: MOTIVOS_IA.SALIDA_INVALIDA, detalle: MOTIVOS_SALIDA.FUEGO_SIN_EVENTO, texto: null, tokens: t, reintentos: 0 };
    const contra = validarContraTurno(v.texto, contexto);
    if (contra) return { ok: false, error: null, motivo: MOTIVOS_IA.SALIDA_INVALIDA, detalle: contra, texto: null, tokens: t, reintentos: 0 };
    return { ok: true, error: null, motivo: null, texto: v.texto, tokens: t, reintentos: 0, modelo: modelo.modeloId };
  }

  /** P5: generación libre para el estilista (mensajes ya armados). Lanza si no está lista o pasa el tiempo; quien llama cae al borrador. */
  async function generar(mensajes, { maxTokens = 160, temperatura = TEMPERATURA_LOCAL } = {}) {
    if (!motor) throw new Error('local_no_listo');
    const espera = ESPERA_ESTILO_MS[nivel] ?? ESPERA_ESTILO_MS['local-pc'];
    // D4/E3: mientras el motor siga con una generación vencida no se encola otra: error enseguida.
    const n = tomarCandado();
    if (n === null) throw Object.assign(new Error('ocupado'), { ocupado: true });
    const vieja = correr(n, mensajes, { maxTokens, temperatura, piensa: modelo?.piensa });
    const crudo = await Promise.race([vieja, esperar(espera).then(() => { throw new Error('tiempo'); })]);
    return limpiarPensamiento(typeof crudo?.texto === 'string' ? crudo.texto : '');
  }

  async function descargar() {
    const m = motor; motor = null; modelo = null; estado = 'apagada'; ocupado = false; numeroGen += 1; // E3: una generación vieja que termine ya no libera nada
    try { await m?.descargar?.(); } catch { /* nada */ }
  }

  try { env.window?.addEventListener?.('pagehide', () => { descargar(); }); } catch { /* sin ventana */ }
  return { cargar, listo: () => Boolean(motor), pedir, generar, descargar, estado: () => estado, modelo: () => modelo?.modeloId ?? null };
}
