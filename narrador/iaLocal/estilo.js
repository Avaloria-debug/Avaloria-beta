// P5: la IA local como ESTILISTA. El código decide qué pasa y escribe el borrador; el modelo solo lo redacta mejor en momentos
// clave (primera llegada, despertar). Cualquier fallo o salida dudosa → sale el borrador, sin avisar nunca al jugador.
import { contarOraciones } from '../ia.js';
import { franjaDe } from '../seleccion.js';
import { npcsPresentes } from '../turno.js';
import { tieneAlias, datosFocos } from '../focos.js';

export const LIMITES_SALIDA = Object.freeze({
  normal: Object.freeze({ oraciones: 3, caracteres: 600 }),
  clave: Object.freeze({ oraciones: 6, caracteres: 900 }),
});
export const TEMPERATURA_ESTILO = 0.3;
export const TOKENS_ESTILO = Object.freeze({ normal: 160, clave: 260 });
export const MAX_FICHA = 900;
export const MAX_FALLOS_ESTILO = 3;
export const PAUSA_ESTILO_MS = 5 * 60 * 1000; // D4: tres fallos seguidos = pausa de 5 minutos, no apagado definitivo
let fallosSeguidos = 0; // C2: en memoria
let pausaHasta = 0;
let ahora = () => Date.now(); // reloj inyectable para probar
export const usarRelojEstilo = (f) => { ahora = typeof f === 'function' ? f : () => Date.now(); };
/** En pausa solo mientras dura; pasada la pausa, el siguiente intento es de prueba: si acierta, contador a 0; si falla, otra pausa. */
export const estilistaApagada = () => fallosSeguidos >= MAX_FALLOS_ESTILO && ahora() < pausaHasta;
export const reiniciarEstilista = () => { fallosSeguidos = 0; pausaHasta = 0; };

// D3/E4: contador en memoria para medir con el modelo real por qué se descarta lo que escribe. Invariante: intentos = usados + iguales + suma(descartados).
const MOTIVOS = ['cifra', 'cielo', 'npc', 'lugar', 'objeto', 'alias', 'formato', 'error'];
const nuevoContador = () => ({ intentos: 0, usados: 0, iguales: 0, descartados: Object.fromEntries(MOTIVOS.map((m) => [m, 0])) });
let contador = nuevoContador();
export const estadisticasEstilo = () => ({ intentos: contador.intentos, usados: contador.usados, iguales: contador.iguales, descartados: { ...contador.descartados } });
export const reiniciarEstadisticasEstilo = () => { contador = nuevoContador(); };
const MIN_PROPORCION = 0.4; // la salida no puede ser mucho más corta que el borrador (no se pierden hechos)

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const FRANJA_TXT = { madrugada: 'madrugada', manana: 'mañana', tarde: 'tarde', noche: 'noche' };

/** true si ninguna palabra con mayúscula a mitad de oración queda fuera de `permitidos` (nombres propios inventados = false). */
export function sinNombresNuevos(texto, permitidos = []) {
  const ok = new Set(permitidos.flatMap((p) => String(p).split(/\s+/)).map((w) => norm(w.replace(/[^\p{L}]/gu, ''))).filter(Boolean));
  let inicio = true;
  for (const m of String(texto ?? '').matchAll(/(\p{L}[\p{L}'’]*)|([.!?…:\n—«¿¡"]+)|\S/gu)) {
    if (m[2] !== undefined) { if (/[.!?…:\n—«¿¡"]/.test(m[2])) inicio = true; continue; }
    if (m[1] === undefined) continue;
    if (!inicio && /^\p{Lu}/u.test(m[1]) && !ok.has(norm(m[1]))) return false;
    inicio = false;
  }
  return true;
}

/** Nombres permitidos: con `estado`, solo los NPC presentes y el lugar actual (C1); sin `estado`, todo el mundo (uso viejo). Más las palabras con mayúscula del borrador. */
export function permitidosDe({ borrador = '', contenido = {}, estado = null } = {}) {
  let base;
  if (estado) {
    let gente = [];
    try { gente = npcsPresentes(estado, contenido).map((n) => n.nombre); } catch { /* sin presentes */ }
    base = [...gente, (contenido.escenas ?? []).find((e) => e.id === estado?.jugador?.escenaId)?.nombre ?? ''];
  } else base = [...(contenido.npcs ?? []).map((n) => n.nombre), ...(contenido.escenas ?? []).map((e) => e.nombre)];
  const delBorrador = [...String(borrador).matchAll(/\p{Lu}[\p{L}]+/gu)].map((m) => m[0]);
  return [...base, ...delBorrador];
}

const CIELO = /(^|[^a-z0-9])(sol|soles|estrellas?|lunas?|lluvias?|tormentas?|nieblas?|nieves?)(?![a-z0-9])/g; // E5: el grupo 1 es el límite previo (sin lookbehind); la palabra es el grupo 2
export const HERRAMIENTAS = ['antorcha', 'cuerda', 'ganzua', 'martillo', 'linterna', 'brujula', 'pala', 'cayado'];
const ARMAS = ['cuchillo', 'daga', 'espada', 'lanza', 'hacha', 'arco', 'flecha', 'punal', 'maza', 'garrote', 'baston', 'ballesta', 'martillo', 'navaja', 'sable', 'estoque'];
const CLASES_OBLIGADAS = new Set(['animal', 'objeto']);
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hay = (n, w, plural = false) => new RegExp(`(^|[^a-z0-9])${esc(w)}${plural ? 's?' : ''}($|[^a-z0-9])`).test(n);
const cifrasDe = (t) => (String(t).match(/\d+/g) ?? []).sort().join(',');

/** C1: lo que la salida del modelo debe conservar (alias de foco y NPC del borrador) y lo que no puede sumar (NPC/lugar ausentes, armas u objetos). */
export function reglasDe({ amp, contenido = {}, estado = null, borrador = '' } = {}) {
  const nb = norm(borrador);
  const F = datosFocos(amp);
  const conservar = new Set();
  // D3: solo se obliga el alias de focos de clase animal u objeto; polvo, luz, ruido, lugares y gente anónima quedan libres.
  for (const d of Object.values(F?.defs ?? {})) if (CLASES_OBLIGADAS.has(d.clase)) for (const a of d.alias ?? []) if (tieneAlias(nb, a)) conservar.add(norm(String(a)).trim());
  for (const n of contenido.npcs ?? []) { const c = norm(n.nombre.split(' ')[0]); if (c.length >= 3 && hay(nb, c)) conservar.add(c); }
  const permitidos = permitidosDe({ borrador, contenido, estado });
  const ok = new Set(permitidos.flatMap((p) => String(p).split(/\s+/)).map((w) => norm(w.replace(/[^\p{L}]/gu, ''))).filter(Boolean));
  const prohibidosNpc = [];
  const prohibidosLugar = [];
  for (const n of contenido.npcs ?? []) { const c = norm(n.nombre.split(' ')[0]); if (c.length >= 3 && !ok.has(c) && !hay(nb, c)) prohibidosNpc.push(c); }
  const lugarActual = estado?.jugador?.escenaId;
  for (const e of contenido.escenas ?? []) { const c = norm(e.nombre).trim(); if (e.id !== lugarActual && c && !hay(nb, c)) prohibidosLugar.push(c); }
  // D3: lista cerrada (armas + herramientas). Las palabras comunes (agua, carta, mapa, vino…) ya no cuentan como objeto.
  const objetos = [...ARMAS, ...HERRAMIENTAS];
  return { permitidos, conservar: [...conservar], prohibidos: [...prohibidosNpc, ...prohibidosLugar], prohibidosNpc, prohibidosLugar, objetos };
}

/** C1/D3: motivo por el que la salida rompe las reglas frente al borrador, o null si las respeta. */
function motivoDeRechazo(t, borrador, reglas) {
  if (cifrasDe(t) !== cifrasDe(borrador)) return 'cifra';
  const nt = norm(t); const nb = norm(borrador);
  for (const m of nt.matchAll(CIELO)) if (!new RegExp(`(^|[^a-z0-9])${m[2]}($|[^a-z0-9])`).test(nb)) return 'cielo';
  for (const w of reglas.conservar ?? []) if (!hay(nt, w)) return 'alias';
  for (const w of reglas.prohibidosNpc ?? reglas.prohibidos ?? []) if (hay(nt, w)) return 'npc';
  for (const w of reglas.prohibidosLugar ?? []) if (hay(nt, w)) return 'lugar';
  for (const w of reglas.objetos ?? []) if (hay(nt, w, true) && !hay(nb, w, true)) return 'objeto';
  return null;
}

/** Ficha corta (≤900c) para el modelo: lugar, franja, herida, quién está y 2 ejemplos de voz. Solo datos del estado. */
export function fichaDe({ amp, contenido, estado, momento = 'normal' }) {
  const esc = (contenido?.escenas ?? []).find((x) => x.id === estado?.jugador?.escenaId);
  const l = [`Momento: ${momento === 'clave' ? 'importante' : 'común'}.`];
  l.push(`Lugar: ${esc?.nombre ?? 'un lugar'}${esc?.desc ? ` (${String(esc.desc).slice(0, 140)})` : ''}.`);
  l.push(`Hora: ${FRANJA_TXT[franjaDe(estado?.reloj?.hora ?? '08:00')] ?? 'día'}.`);
  const h = estado?.ext?.herida;
  if (h && Number.isFinite(estado?.reloj?.dia) && estado.reloj.dia - h.dia < 2) l.push(`Dolor: ${h.zona}.`);
  let gente = [];
  try { gente = npcsPresentes(estado, contenido).map((n) => n.nombre); } catch { /* sin presentes */ }
  if (gente.length) l.push(`Presentes: ${gente.slice(0, 3).join(', ')}.`);
  let ficha = l.join(' ');
  for (const [i, e] of (amp?.voz?.ejemplos ?? []).slice(0, 2).entries()) {
    const sig = `${ficha}\nEjemplo de voz ${i + 1}: ${e}`;
    if (sig.length <= MAX_FICHA) ficha = sig;
  }
  return ficha.slice(0, MAX_FICHA);
}

const SISTEMA = 'Reescribís borradores de narración en español rioplatense, en segunda persona (voseo). Solo cambiás la redacción: no agregás ni quitás hechos, personajes, nombres, objetos ni diálogos, y mantenés el orden. Más presencia sensorial (luz, olor, sonido), sin adornos vacíos. Mantenés los párrafos separados por una línea en blanco. Sin listas, títulos ni comillas. Devolvés solo el texto.';

/** Devuelve el texto del modelo si es válido; en cualquier otro caso, el borrador. Nunca lanza. */
export async function estilizar({ borrador, ficha, momento = 'normal', permitidos = [], reglas = null, generar }) {
  if (estilistaApagada()) return borrador; // C2: sin llamada, sin espera
  contador.intentos += 1;
  const descartar = (motivo) => { contador.descartados[motivo] += 1; return borrador; };
  try {
    const lim = LIMITES_SALIDA[momento] ?? LIMITES_SALIDA.normal;
    let crudo;
    try {
      crudo = await generar(
        [{ role: 'system', content: `${SISTEMA}\n\n${ficha ?? ''}` }, { role: 'user', content: `Borrador:\n${borrador}\n\nReescribilo en hasta ${lim.oraciones} oraciones.` }],
        { maxTokens: TOKENS_ESTILO[momento] ?? TOKENS_ESTILO.normal, temperatura: TEMPERATURA_ESTILO },
      );
    } catch (e) {
      // El motor ocupado con una generación vieja no cuenta como fallo: no se encoló nada.
      if (!e?.ocupado) { fallosSeguidos += 1; if (fallosSeguidos >= MAX_FALLOS_ESTILO) pausaHasta = ahora() + PAUSA_ESTILO_MS; }
      return descartar('error');
    }
    fallosSeguidos = 0;
    const t = String(crudo ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    if (!t) return descartar('formato');
    if (t === borrador) { contador.iguales += 1; return borrador; } // E4: ni uso ni descarte
    if (/\n\s*\n/.test(t)) return descartar('formato'); // C2: la salida estilizada es un solo párrafo
    if (/[{}[\]<>]/.test(t) || /[\p{L}\p{N}]_[\p{L}\p{N}]/u.test(t)) return descartar('formato');
    if (t.length > lim.caracteres || contarOraciones(t) > lim.oraciones) return descartar('formato');
    if (t.length < borrador.length * MIN_PROPORCION) return descartar('formato');
    if (!sinNombresNuevos(t, permitidos)) return descartar('npc');
    const motivo = reglas ? motivoDeRechazo(t, borrador, reglas) : null; // C1: cifras, alias, NPC/lugar ausentes, cielo y objetos
    if (motivo) return descartar(motivo);
    for (const q of borrador.match(/«[^»]*»/g) ?? []) if (!t.includes(q)) return descartar('formato'); // los diálogos no se tocan
    contador.usados += 1;
    return t;
  } catch {
    return descartar('error');
  }
}
