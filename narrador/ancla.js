// P1 (t43): ancla de lugar y hora. Tras un desmayo o un descanso ubica al jugador con la luz, el ruido o el olor
// de la hora NUEVA y, si pasó tiempo, cuánto. Sin texto propio: todo sale de amp.anclas y amp.lapso (t43).
import { franjaDe } from './seleccion.js';
import { elegirLinea } from './historial.js';
import { CIELO } from './cielo.js';

/** Horas pasadas → tamaño del lapso: corto (<4), medio (4–6), largo (7 o más). */
export const lapsoDe = (horas) => (horas >= 7 ? 'largo' : horas >= 4 ? 'medio' : 'corto');

/**
 * @param {{ amp: object, escenaId: string, hora: string, horasPasadas?: number, rng: () => number, clima?: string, motivo?: string }} p
 * @returns {string} lapso (si horasPasadas > 0) + ancla de la escena y franja; '' si no hay contenido.
 * Con clima ≠ despejado se quitan las frases con sol, estrellas, luna, cielo o calor; si no queda ninguna, sale `anclaClima`.
 * `motivo: 'descanso'` usa `lapsoDescanso` (sin «perdiste la cuenta de las horas» ni cuerpo dormido);
 * `motivo: 'despertar'` usa `lapsoDespertar` (desorientación y tiempo perdido, sin piernas ni hambre).
 */
export function anclaDe({ amp, escenaId, hora, horasPasadas = 0, rng, clima = 'despejado', motivo = null }) {
  const franja = franjaDe(hora);
  let pool = amp?.anclas?.[escenaId]?.[franja];
  if (clima && clima !== 'despejado') {
    const sin = (Array.isArray(pool) ? pool : []).filter((x) => typeof x === 'string' && !CIELO.test(x));
    pool = sin.length ? sin : amp?.anclaClima?.[clima]?.[franja] ?? [];
  }
  const ancla = elegirLinea(pool, rng);
  const tam = lapsoDe(horasPasadas);
  const lapso = horasPasadas > 0 ? elegirLinea((motivo === 'descanso' && amp?.lapsoDescanso?.[tam]) || (motivo === 'despertar' && amp?.lapsoDespertar?.[tam]) || amp?.lapso?.[tam], rng) : null;
  return [lapso, ancla].filter(Boolean).join(' ');
}
