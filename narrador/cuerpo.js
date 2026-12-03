// P3 (t45): cuerpo y consecuencias. Una herida grave guarda su zona (`ext.herida = { zona, dia }`); el despertar la nombra y,
// durante ~2 días, aparece como un latido ocasional. Sin texto propio: las frases salen de amp.cuerpo (t45).
import { elegirLinea } from './historial.js';

export const ZONAS = Object.freeze(['costado', 'cabeza', 'hombro', 'brazo', 'pierna', 'espalda']);
export const DIAS_DE_DOLOR = 2;
export const PROB_LATIDO = 1 / 3;

const POR_CAUSA = [
  [/garrote|palo|bast[oó]n|cayado|martillo|pu[nñ]o|piedra/, ['cabeza', 'costado', 'espalda', 'hombro']],
  [/espada|daga|cuchillo|hacha|lanza|filo/, ['costado', 'brazo', 'hombro', 'espalda']],
  [/colmillo|diente|garra|casco|cuerno|pico|veneno/, ['pierna', 'brazo', 'costado']],
];

/** Zona herida según la causa (`{ arma, clase }` del rival o un texto); sin pista, cualquiera. */
export function zonaDeHerida(rng, causa) {
  const t = String(typeof causa === 'object' && causa ? `${causa.arma ?? ''} ${causa.clase === 'animal' ? 'garra' : ''}` : causa ?? '').toLowerCase();
  const pool = POR_CAUSA.find(([re]) => re.test(t))?.[1] ?? ZONAS;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

/** C5: ¿la salud ya no duele? (ileso o magullado). */
export const sinDolor = (salud) => ['ileso', 'magullado'].includes(salud?.estado);

/** C5: curarse apaga el dolor: borra la herida y el último latido. Si solo baja de grave a herido, la zona se conserva. */
export function apagarDolor(ext) {
  if (!ext || (!('herida' in ext) && !('ultimoLatido' in ext))) return ext;
  const { herida, ultimoLatido, ...resto } = ext;
  void herida; void ultimoLatido;
  return resto;
}

/** Frase del cuerpo para la herida activa (`tipo`: 'despertar' | 'latido'); null sin herida o pasados DIAS_DE_DOLOR días. */
export function lineaDeCuerpo({ amp, ext, dia, tipo, rng }) {
  const h = ext?.herida;
  if (!h || !Number.isFinite(dia) || dia - h.dia >= DIAS_DE_DOLOR || sinDolor(ext?.salud)) return null; // C5: curado no duele, aunque quede la herida
  return elegirLinea(amp?.cuerpo?.[tipo]?.[h.zona], rng) ?? null;
}
