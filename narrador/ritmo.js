// P4: composición y ritmo. Sin texto propio. `unirCortas` suaviza el staccato; `densidadEfectiva` ajusta cuánto se narra según el momento.

const MAX_CORTA = 45;
const NIVELES = ['breve', 'normal', 'rica'];

/**
 * Une dos oraciones cortas (≤45c) solo si hablan de lo mismo: la 1ª es acción del jugador (verbo en -ás/-és/-ís, o «Te »/«Tu ») y la 2ª arranca con «Te »/«Tu »:
 * «Dudás un instante. Te pega en el costado.» → «Dudás un instante; te pega en el costado.» No une si la 2ª trae «:» o «;», ni si la 1ª ya tiene «;».
 * Nunca toca lo que está entre « »; une como máximo dos oraciones por vez; idempotente. Cada párrafo (\n\n) se trata por separado.
 */
export function unirCortas(texto) {
  if (typeof texto !== 'string' || !texto) return texto;
  return texto.split(/(\n\s*\n)/).map((p) => (/^\s*$/.test(p) ? p : unirParrafo(p))).join('');
}

// C6: palabras en -ás/-és/-ís que no son verbo del jugador.
const NO_VERBO = new Set(['mas', 'ademas', 'quizas', 'jamas', 'atras', 'detras', 'demas', 'despues', 'tambien', 'pais', 'anis', 'interes', 'traves', 'cortes', 'ingles', 'frances', 'aun', 'ves']);
const sinTilde = (w) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const esAccionDelJugador = (o) => {
  if (/^(Te|Tu) /.test(o)) return true;
  const w = o.match(/^\p{L}+/u)?.[0] ?? '';
  return /(ás|és|ís)$/u.test(w) && !NO_VERBO.has(sinTilde(w));
};

/** E5: parte tras «. ! ? …» + espacios, igual que una separación con «mirar atrás» pero sin él (Safari < 16.4). Los demás saltos de línea quedan dentro de la oración. */
function partirOraciones(s) {
  const partes = [];
  const re = /[.!?…]\s+/g;
  let ini = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) { partes.push(s.slice(ini, m.index + 1)); ini = m.index + m[0].length; }
  partes.push(s.slice(ini));
  return partes;
}

function unirParrafo(p) {
  const citas = [];
  const base = p.replace(/«[^»]*»/g, (m) => { citas.push(m); return `\u0000${citas.length - 1}\u0000`; });
  const oraciones = partirOraciones(base);
  const sal = [];
  for (const o of oraciones) {
    const prev = sal.at(-1);
    const une = prev && /\.$/.test(prev) && !prev.includes(';') && prev.length <= MAX_CORTA && o.length <= MAX_CORTA
      && /^(Te|Tu) /.test(o) && esAccionDelJugador(prev) && !/[:;]/.test(o) && !prev.includes('\u0000') && !o.includes('\u0000');
    if (une) sal[sal.length - 1] = `${prev.slice(0, -1)}; ${o[0].toLowerCase()}${o.slice(1)}`;
    else sal.push(o);
  }
  return sal.join(' ').replace(/\u0000(\d+)\u0000/g, (_, i) => citas[Number(i)]);
}

/** Momento clave (primera llegada, despertar) → rica, salvo que el jugador eligió breve; momento repetido → un nivel menos. */
export function densidadEfectiva(elegida, momento) {
  const d = NIVELES.includes(elegida) ? elegida : 'normal';
  if (momento === 'clave') return d === 'breve' ? 'breve' : 'rica';
  if (momento === 'repetida') return NIVELES[Math.max(0, NIVELES.indexOf(d) - 1)];
  return d;
}
