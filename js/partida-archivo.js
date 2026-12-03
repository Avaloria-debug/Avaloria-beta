// Exportar e importar la partida como archivo (H5). Funciones puras, sin DOM ni almacenamiento: la página arma el Blob y escribe las claves.
// Formato: { formato: 'avaloria-partida', formatoVersion: 1, creado, saveVersion, personaje, mundo, ranura }.
// El archivo NUNCA lleva la clave de Groq ni otra clave (R15) ni las preferencias de audio.
export const FORMATO = 'avaloria-partida';
export const FORMATO_VERSION = 1;
export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_NOMBRE = 40;
export const MOTIVOS_ARCHIVO = Object.freeze({ VACIO: 'vacio', GRANDE: 'grande', NO_JSON: 'no_json', FORMATO: 'formato', VERSION: 'version', ESTADO_INVALIDO: 'estado_invalido' });

const RE_CLAVE_SECRETA = /^(avaloria)?(groq)?(api)?(key|clave)$|apikey|groqkey|^avaloriagroqapikey$/i;
const RE_VALOR_SECRETO = /gsk_[A-Za-z0-9_-]{8,}/g;
// eslint-disable-next-line no-control-regex
const RE_CONTROL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;

/** Copia profunda sin propiedades que parezcan claves y con cualquier `gsk_…` tapado. */
export function sinSecretos(valor) {
  if (typeof valor === 'string') return valor.replace(RE_VALOR_SECRETO, '***');
  if (Array.isArray(valor)) return valor.map(sinSecretos);
  if (valor && typeof valor === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(valor)) { if (!RE_CLAVE_SECRETA.test(k)) out[k] = sinSecretos(v); }
    return out;
  }
  return valor;
}

/** Nombre del personaje: sin controles ni `<`/`>`, espacios simples y como mucho 40 caracteres. */
export function limpiarNombre(nombre) {
  return String(nombre ?? '').replace(RE_CONTROL, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE);
}

const conNombreLimpio = (p) => {
  if (!p || typeof p !== 'object') return p;
  const out = { ...p };
  if (out.personaje && typeof out.personaje === 'object') out.personaje = { ...out.personaje, nombre: limpiarNombre(out.personaje.nombre) };
  if (out.estadoNarrador && typeof out.estadoNarrador === 'object' && out.estadoNarrador.jugador && typeof out.estadoNarrador.jugador === 'object') {
    out.estadoNarrador = { ...out.estadoNarrador, jugador: { ...out.estadoNarrador.jugador, nombre: limpiarNombre(out.estadoNarrador.jugador.nombre) } };
  }
  return out;
};

/** @returns {string} texto JSON del archivo de partida */
export function armarArchivo({ personaje, mundo, ranura = null, saveVersion, creado = new Date() }) {
  return JSON.stringify({
    formato: FORMATO,
    formatoVersion: FORMATO_VERSION,
    creado: new Date(creado).toISOString(),
    saveVersion,
    personaje: sinSecretos(personaje),
    mundo: sinSecretos(mundo),
    ranura: ranura ? sinSecretos(ranura) : null,
  }, null, 1);
}

const mal = (motivo, detalle = '') => ({ ok: false, motivo, detalle });

/**
 * Lee y valida un archivo de partida. No lanza nunca. `validar(estadoNarrador)` debe lanzar si el estado no sirve (Narrador.cargar).
 * @returns {{ ok: true, partida: { personaje, mundo, ranura } } | { ok: false, motivo: string, detalle: string }}
 */
export function leerArchivo(texto, { validar, saveVersion } = {}) {
  try {
    if (typeof texto !== 'string' || texto.trim() === '') return mal(MOTIVOS_ARCHIVO.VACIO);
    if (texto.length > MAX_BYTES) return mal(MOTIVOS_ARCHIVO.GRANDE);
    let obj;
    try { obj = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch { return mal(MOTIVOS_ARCHIVO.NO_JSON); }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || obj.formato !== FORMATO) return mal(MOTIVOS_ARCHIVO.FORMATO);
    if (obj.formatoVersion !== FORMATO_VERSION) return mal(MOTIVOS_ARCHIVO.VERSION, `formato ${obj.formatoVersion}`);
    if (saveVersion !== undefined && obj.saveVersion !== saveVersion) return mal(MOTIVOS_ARCHIVO.VERSION, `partida ${obj.saveVersion}`);
    const p = obj.personaje;
    if (!p || typeof p !== 'object' || p.vivo === false || (saveVersion !== undefined && p.version !== saveVersion)) return mal(MOTIVOS_ARCHIVO.ESTADO_INVALIDO, 'personaje');
    if (!p.estadoNarrador || typeof p.estadoNarrador !== 'object') return mal(MOTIVOS_ARCHIVO.ESTADO_INVALIDO, 'sin estadoNarrador');
    if (typeof validar === 'function') {
      try { validar(p.estadoNarrador); } catch (e) { return mal(MOTIVOS_ARCHIVO.ESTADO_INVALIDO, String(e?.message ?? e).slice(0, 120)); }
    }
    const ranura = obj.ranura && typeof obj.ranura === 'object' && obj.ranura.personajeState && typeof obj.ranura.personajeState === 'object'
      ? { ...obj.ranura, personajeState: conNombreLimpio(obj.ranura.personajeState) } : null;
    return { ok: true, partida: { personaje: conNombreLimpio(p), mundo: obj.mundo && typeof obj.mundo === 'object' ? obj.mundo : null, ranura } };
  } catch (e) {
    return mal(MOTIVOS_ARCHIVO.ESTADO_INVALIDO, String(e?.message ?? e).slice(0, 120));
  }
}

/** Nombre del archivo a descargar: avaloria-partida-AAAA-MM-DD.json */
export const nombreDeArchivo = (fecha = new Date()) => `avaloria-partida-${new Date(fecha).toISOString().slice(0, 10)}.json`;
