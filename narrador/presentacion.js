// P2 (t44): presentación de personajes. La primera vez que sale un NPC: «Nombre completo, descriptor»; después, solo el nombre corto.
// Sin texto propio: los descriptores salen de amp.presentacion (t44). No muta el `ext` que recibe.

/** @returns {{ texto: string, ext: object }} `ext` nuevo con `presentados` solo si esta mención presenta al NPC. */
export function nombreDe({ amp, contenido, ext, npcId }) {
  const n = (contenido?.npcs ?? []).find((x) => x.id === npcId);
  if (!n) return { texto: '', ext };
  const corto = n.nombre.split(' ')[0];
  const desc = amp?.presentacion?.[npcId];
  const ya = Array.isArray(ext?.presentados) ? ext.presentados : [];
  if (typeof desc !== 'string' || !desc || ya.includes(npcId)) return { texto: corto, ext };
  return { texto: `${n.nombre}, ${desc}`, ext: { ...ext, presentados: [...ya, npcId] } };
}

/**
 * Una línea que abre con el nombre corto del NPC («Maren abre los postigos.») pasa a presentarlo la primera vez
 * («Maren de Orst, la archivista de …, abre los postigos.»). Si la línea no abre con su nombre, queda igual.
 * @returns {{ texto: string, ext: object }}
 */
export function presentarEnLinea({ amp, contenido, ext, npcId, linea }) {
  const n = (contenido?.npcs ?? []).find((x) => x.id === npcId);
  const corto = n?.nombre.split(' ')[0];
  if (!n || typeof linea !== 'string' || !linea.startsWith(`${corto} `)) return { texto: linea, ext };
  const r = nombreDe({ amp, contenido, ext, npcId });
  if (r.ext === ext) return { texto: linea, ext };
  return { texto: `${r.texto},${linea.slice(corto.length)}`, ext: r.ext };
}

const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const FIN_ORACION = /[.!?…\n]/;
const MIN_ORACION = 40; // D6: en una oración más corta que esto el descriptor se come toda la frase
const ANTES_DE_NOMBRE = /^(?:hasta|con|junto a|ante)$/i;

/** D6: límites de la oración que contiene la posición `i` y lo que hay en ella antes de `i`. */
function oracionDe(t, i, fin) {
  let a = i; while (a > 0 && !FIN_ORACION.test(t[a - 1])) a--;
  let b = fin; while (b < t.length && !FIN_ORACION.test(t[b])) b++;
  const previo = t.slice(a, i).replace(/^[\s»—\-"]+/u, '').trim();
  return { previo, largo: t.slice(a, b).replace(/«[^»]*»/g, '').trim().length };
}

/**
 * C3/D6: presenta a cada NPC una sola vez en el texto armado del turno (fuera de «»): «Ysolde» → «Ysolde Varn, la pescadora de …».
 * D6: se presenta en la primera mención en que el personaje es el sujeto (el nombre abre la oración o sigue a «Hasta/Con/Junto a/Ante»)
 * y la oración no es corta (> 40 caracteres); las menciones anteriores quedan con el nombre corto. Si ninguna cumple, se presenta
 * en la primera mención de oración larga y, en último caso, en la primera, para que nunca quede nombrado sin presentarse.
 * Ajusta las comas: si sigue «,» o «.» no se duplica; si sigue una palabra, se cierra el descriptor con «,». Marca `ext.presentados`.
 * @returns {{ texto: string, ext: object }}
 */
export function presentarEnTexto({ amp, contenido, ext, texto }) {
  if (typeof texto !== 'string' || !texto) return { texto, ext };
  let t = texto;
  let e = ext;
  for (const n of contenido?.npcs ?? []) {
    const ya = Array.isArray(e?.presentados) ? e.presentados : [];
    const desc = amp?.presentacion?.[n.id];
    if (typeof desc !== 'string' || !desc || ya.includes(n.id)) continue;
    const corto = n.nombre.split(' ')[0];
    const huecos = [...t.matchAll(/«[^»]*(?:»|$)/g)].map((m) => [m.index, m.index + m[0].length]);
    // E5: sin lookbehind; el grupo 1 es el límite previo, así que el índice y el texto de la mención son los del grupo 2.
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${escRe(n.nombre)}|${escRe(corto)})(?![\\p{L}\\p{N}])`, 'gu');
    const menciones = [...t.matchAll(re)].map((x) => ({ index: x.index + x[1].length, 0: x[2] })).filter((m) => !huecos.some(([a, b]) => m.index >= a && m.index < b))
      .map((m) => ({ m, ...oracionDe(t, m.index, m.index + m[0].length) }))
      // El largo cuenta el nombre completo (así queda la oración al presentar), sin el descriptor.
      .map((x) => ({ ...x, sujeto: x.previo === '' || ANTES_DE_NOMBRE.test(x.previo), larga: x.largo + (x.m[0] === corto ? n.nombre.length - corto.length : 0) > MIN_ORACION }));
    const elegida = menciones.find((x) => x.sujeto && x.larga) ?? menciones.find((x) => x.larga) ?? menciones[0];
    if (!elegida) continue;
    const { m } = elegida;
    const fin = m.index + m[0].length;
    const coma = /^\s+[\p{L}\p{N}]/u.test(t.slice(fin)) ? ',' : '';
    t = `${t.slice(0, m.index)}${n.nombre}, ${desc}${coma}${t.slice(fin)}`;
    e = { ...e, presentados: [...ya, n.id] };
  }
  return { texto: t, ext: e };
}
