// D1/D2: cielo coherente con el clima y la hora. Un solo criterio, compartido por ancla.js e historial.js.
// Sin texto propio: solo decide si una frase ya escrita puede salir en este turno.
export const CIELO = /\b(sol|estrellas?|luna|cielo|calor)\b/i;
// Palabras que muestran que la frase habla del cielo *tapado*: «el cielo gris», «el sol detrás de la bruma». Con clima ≠ despejado
// una frase de cielo solo pasa si trae alguna; sin ella («el sol pega fuerte», «cielo estrellado») contradice el clima.
export const CIELO_TAPADO = /\b(llu\w*|llov\w*|niebl\w*|nebl\w*|bruma\w*|nubes?|nubl\w*|nuboso\w*|tormenta\w*|garúa|chaparr\w*|aguacero\w*|gris(?:es)?|plomiz\w*|encapotad\w*|cubiert\w*|tapad\w*|tapa|velad\w*|oculta\w*|mancha)\b/i;
// Con clima ≠ despejado contradicen: el sol, las estrellas, la luna, el calor y un cielo descrito como claro. «El cielo» a secas
// («leer el cielo», «el cielo está cerrado») no contradice nada.
const CIELO_CONTRADICE = /\b(sol|estrellas?|luna|calor)\b|\bcielo\b[^.!?…\n]*\b(azul|despejad\w*|limpi\w*|claro|sereno|raso|abierto|estrellad\w*)\b/i;
const SOL_FUERA_DE_HORA = /\bel sol\b|\bsol (sale|asoma|cae|alto|pega)/i;

const horaEntera = (hora) => { const h = Number(String(hora ?? '').slice(0, 2)); return Number.isFinite(h) && String(hora ?? '').length >= 2 ? h : null; };

/** ¿El sol puede nombrarse a esta hora? Amanecer desde las 05:00; nada después de las 19:59. */
export const hayLuzSolar = (hora) => { const h = horaEntera(hora); return h === null || (h >= 5 && h < 20); };

/**
 * ¿La frase respeta el cielo del turno? Con clima ≠ despejado no hay sol, estrellas, luna, calor ni cielo claro a la vista
 * (cada oración con alguna de esas palabras debe nombrar también el cielo tapado: lluvia, niebla, nubes, «gris»…).
 * Lo que dicen los personajes entre «» no cuenta: hablan del clima en general.
 * de noche o de madrugada (antes de las 05:00 o desde las 20:00) no sale «el sol».
 * Sin clima ni hora conocidos, siempre pasa.
 */
export function cieloOk(texto, { clima = null, hora = null } = {}) {
  if (typeof texto !== 'string') return true;
  if (clima && clima !== 'despejado' && texto.replace(/«[^»]*»/g, ' ').split(/[.!?…\n]+/).some((o) => CIELO_CONTRADICE.test(o) && !CIELO_TAPADO.test(o))) return false;
  if (!hayLuzSolar(hora) && SOL_FUERA_DE_HORA.test(texto)) return false;
  return true;
}
