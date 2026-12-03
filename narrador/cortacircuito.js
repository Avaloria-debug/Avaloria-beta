// Cortacircuito de Groq (H3). Funciones puras con reloj inyectable; el estado vive solo en memoria (nunca en el almacenamiento).
// - `modelo` o `clave`: pausa de toda la sesión (no sirve reintentar: el modelo no existe o la clave no vale).
// - 3 `transitorio` seguidos (red, 5xx o timeout): pausa de 5 minutos y luego UN intento de prueba; si ese falla, otra pausa.
// - un `ok` reinicia todo. `cupo` (429) no lo toca: ya lo maneja la pausa por cupo de narrador/index.js.
// Sin aviso al jugador: durante la pausa el turno sigue por código o IA local.
export const FALLOS_PARA_PAUSAR = 3;
export const PAUSA_TRANSITORIA_MS = 5 * 60 * 1000;

export function crearCortacircuito({ ahora = () => Date.now() } = {}) {
  let sesion = false;
  let seguidos = 0;
  let hasta = 0;
  return {
    enPausa: () => sesion || ahora() < hasta,
    /** @param {'ok'|'clave'|'modelo'|'transitorio'|string|null} motivo */
    registrar(motivo) {
      if (motivo === 'modelo' || motivo === 'clave') { sesion = true; return; }
      if (motivo === 'ok') { sesion = false; seguidos = 0; hasta = 0; return; }
      if (motivo === 'transitorio') { seguidos += 1; if (seguidos >= FALLOS_PARA_PAUSAR) hasta = ahora() + PAUSA_TRANSITORIA_MS; }
    },
    reiniciar() { sesion = false; seguidos = 0; hasta = 0; },
    estado: () => ({ sesion, seguidos, hasta }),
  };
}

// Motivo de Groq a partir de lo que devolvió narrar(): null si no se aprende nada (cupo, límite diario, contexto largo).
export function motivoDeSalida(salida) {
  if (salida?.nivel?.nivel === 'groq') return 'ok';
  const texto = [...(Array.isArray(salida?.errores) ? salida.errores : []), salida?.nivel?.motivo ?? ''].join(' | ');
  if (/modelo_no_disponible/.test(texto)) return 'modelo';
  if (/clave_invalida/.test(texto)) return 'clave';
  if (/error_red/.test(texto)) return 'transitorio';
  if (/salida_invalida/.test(texto)) return 'ok'; // Groq contestó: el servicio anda
  return null;
}

/**
 * Prepara un turno con Groq: en pausa saca la clave (el turno sigue sin Groq) y cuenta los pedidos reales.
 * `cerrar(salida)` anota el resultado en el cortacircuito solo si hubo un pedido.
 */
export function protegerGroq(circuito, { groqKey, http }) {
  const enPausa = circuito.enPausa();
  let pedidos = 0;
  return {
    groqKey: enPausa ? null : (groqKey ?? null),
    http: (url, opciones) => { pedidos += 1; return http(url, opciones); },
    enPausa,
    pedidos: () => pedidos,
    cerrar(salida) {
      if (enPausa || pedidos === 0) return;
      circuito.registrar(motivoDeSalida(salida));
    },
  };
}
