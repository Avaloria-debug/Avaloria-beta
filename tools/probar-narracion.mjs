// Prueba de regresión de la narración (C8). Sin dependencias. Desde la raíz del repo:  node tools/probar-narracion.mjs
// 20 partidas × 80 turnos. Falla ante excepciones, texto vacío, placeholders sueltos, párrafos en minúscula y las métricas de la línea base:
// NPC nombrado antes de presentarse, ancla con sol/estrellas bajo lluvia o nublado, dolor tras curarse, y estilista que acepta
// una cifra cambiada, un objeto inventado o un NPC de otra escena. Todas deben dar 0, salvo el tope de «NPC nombrado más de una vez
// en una llegada» (línea base del original: 88 cada 600 llegadas). D8: suma «cielo contra clima» y «sol de noche» (0) y, solo como
// información, los descartes de la estilista por motivo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(RAIZ, p)).href);
const v3 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/contenido/contenido-v3.json'), 'utf8'));
const { crearPartida, narrar } = await imp('narrador/index.js');
const { cargarAmpliadoNode, OPCIONES_AMPLIADO_PRODUCCION } = await imp('narrador/contenidoAmpliado.js');
const { estilizar, reglasDe, reiniciarEstilista, estadisticasEstilo, reiniciarEstadisticasEstilo } = await imp('narrador/iaLocal/estilo.js');
const amp = await cargarAmpliadoNode(OPCIONES_AMPLIADO_PRODUCCION);

const PARTIDAS = 20;
const TURNOS = 80;
const TOPE_MULTI_POR_600 = 88;
const ENTRADAS = ['miro alrededor', 'voy al mercado', 'examino el suelo', 'descanso', 'voy al camino del norte', 'hablo con Maren', 'voy al archivo', 'busco pelea', 'sigo caminando',
  'voy al lago', 'ataco al guardia', 'voy a la taberna', 'descanso', 'voy al puente', 'robo a un mercader', 'voy al camino del sur', 'insulto al guardia', 'voy al mercado'];
const CIELO = /\b(sol|estrellas?|luna|cielo|calor)\b/i;
const anclasCielo = Object.values(amp.anclas ?? {}).flatMap((o) => Object.values(o).flat()).filter((x) => typeof x === 'string' && CIELO.test(x));
const latidos = Object.values(amp.cuerpo?.latido ?? {}).flat();
const npcs = v3.npcs.filter((n) => typeof amp.presentacion?.[n.id] === 'string');
const corto = (n) => n.nombre.split(' ')[0];
const reNombre = (n) => new RegExp(`(?<![\\p{L}])${corto(n)}(?![\\p{L}])`, 'gu');
const sinCitas = (t) => t.replace(/«[^»]*»/g, ' ');
// «Tras curarse»: sin dolor antes y después del turno (un desmayo en combate deja herido en el mismo turno).
const sinDolor = (s) => !s || ['ileso', 'magullado'].includes(s.estado);

// D1/D2: el cielo respeta el clima y la hora en todo el texto del turno (no solo en el ancla).
const CIELO_VISIBLE = /\b(el sol|sol alto|estrellas?|la luna)\b/i;
const SOL = /\bel sol\b/i;
const TAPADO = /\b(llu\w*|llov\w*|niebl\w*|nebl\w*|bruma\w*|nubes?|nubl\w*|nuboso\w*|tormenta\w*|garúa|chaparr\w*|aguacero\w*|gris(?:es)?|plomiz\w*|encapotad\w*|cubiert\w*|tapad\w*|tapa|velad\w*|oculta\w*|mancha)\b/i;
const cieloMalo = (t) => t.replace(/«[^»]*»/g, ' ').split(/[.!?…\n]+/).find((o) => CIELO_VISIBLE.test(o) && !TAPADO.test(o));
const m = { excepciones: 0, vacios: 0, placeholders: 0, minuscula: 0, nombradoAntes: 0, anclaClima: 0, cieloClima: 0, solNoche: 0, dolorCurado: 0, llegadas: 0, multi: 0 };
const ejemplos = [];
const anotar = (clave, detalle) => { m[clave] += 1; if (ejemplos.length < 12) ejemplos.push(`${clave}: ${detalle}`); };

for (let seed = 1; seed <= PARTIDAS; seed++) {
  let e = crearPartida({ semilla: seed });
  const vistos = new Set();
  for (let t = 0; t < TURNOS; t++) {
    const entrada = ENTRADAS[(t * 7 + seed) % ENTRADAS.length];
    const antes = e;
    let s;
    try {
      s = await narrar(e, { tipo: 'texto', texto: entrada }, { ampliado: amp, densidad: 'normal' });
    } catch (err) {
      anotar('excepciones', `semilla ${seed} turno ${t} «${entrada}»: ${err?.message}`);
      break;
    }
    const tx = String(s.texto ?? '');
    if (!tx.trim()) anotar('vacios', `semilla ${seed} turno ${t} «${entrada}»`);
    if (/\{\w+\}|undefined|\bnull\b|NaN|\[object/.test(tx)) anotar('placeholders', `semilla ${seed} turno ${t}: ${tx.slice(0, 80)}`);
    for (const p of tx.split(/\n\s*\n/)) if (/^\s*\p{Ll}/u.test(p)) anotar('minuscula', `semilla ${seed} turno ${t}: ${p.slice(0, 60)}`);
    const llego = s.estado?.jugador?.escenaId !== antes.jugador?.escenaId;
    if (llego) m.llegadas += 1;
    const fuera = sinCitas(tx);
    for (const n of npcs) {
      const hits = fuera.match(reNombre(n)) ?? [];
      if (hits.length && !vistos.has(n.id) && !tx.includes(`${n.nombre}, ${amp.presentacion[n.id]}`)) anotar('nombradoAntes', `semilla ${seed} turno ${t}: ${n.nombre}`);
      if (hits.length > 1 && llego) m.multi += 1;
      if (hits.length) vistos.add(n.id);
    }
    if ((s.estado?.ext?.clima ?? 'despejado') !== 'despejado' && anclasCielo.some((x) => tx.includes(x))) anotar('anclaClima', `semilla ${seed} turno ${t} (${s.estado.ext.clima})`);
    const climaTurno = s.estado?.ext?.clima ?? 'despejado';
    const horaTurno = Number(String(s.estado?.reloj?.hora ?? '12').slice(0, 2));
    if (climaTurno !== 'despejado' && cieloMalo(tx)) anotar('cieloClima', `semilla ${seed} turno ${t} (${climaTurno}): ${cieloMalo(tx).trim().slice(0, 70)}`);
    if ((horaTurno < 5 || horaTurno >= 20) && SOL.test(tx)) anotar('solNoche', `semilla ${seed} turno ${t} (${horaTurno} h)`);
    if (sinDolor(antes.ext?.salud) && sinDolor(s.estado?.ext?.salud) && latidos.some((x) => tx.includes(x))) anotar('dolorCurado', `semilla ${seed} turno ${t}`);
    e = s.estado;
    if (e?.ext?.muerto) break;
  }
}

// Estilista: debe devolver el borrador ante una cifra cambiada, un objeto inventado o un NPC de otra escena.
const lago = v3.escenas.find((x) => /lago/i.test(x.nombre))?.id;
const base = crearPartida({ semilla: 1 });
const estado = { ...base, jugador: { ...base.jugador, escenaId: lago ?? base.jugador.escenaId } };
const borrador = 'Pagás 12 monedas por el pan. La plaza huele a humo y a pan tibio.';
const intento = async (salida) => {
  reiniciarEstilista();
  const reglas = reglasDe({ amp, contenido: v3, estado, borrador });
  return estilizar({ borrador, ficha: '', momento: 'clave', permitidos: reglas.permitidos, reglas, generar: async () => salida });
};
reiniciarEstadisticasEstilo();
const est = {
  cifra: (await intento('Pagás 20 monedas por el pan. La plaza huele a humo y a pan tibio.')) !== borrador ? 1 : 0,
  objeto: (await intento('Pagás 12 monedas por el pan, con un cuchillo al cinto. La plaza huele a humo y a pan tibio.')) !== borrador ? 1 : 0,
  npc: (await intento('Pagás 12 monedas por el pan. Maren cruza la plaza entre el humo y el olor a pan tibio.')) !== borrador ? 1 : 0,
};
reiniciarEstilista();
const descartes = estadisticasEstilo();

const tope = Math.max(TOPE_MULTI_POR_600, Math.ceil((TOPE_MULTI_POR_600 * m.llegadas) / 600));
const filas = [
  ['excepciones', m.excepciones, 0], ['texto vacío', m.vacios, 0], ['placeholders', m.placeholders, 0], ['párrafo en minúscula', m.minuscula, 0],
  ['NPC nombrado antes de presentarse', m.nombradoAntes, 0], ['ancla con sol/estrellas/luna bajo lluvia, nublado o niebla', m.anclaClima, 0],
  ['cielo contra clima (sol, estrellas o luna con clima ≠ despejado)', m.cieloClima, 0], ['sol de noche (20:00–04:59)', m.solNoche, 0],
  ['dolor tras curarse', m.dolorCurado, 0], ['estilista acepta cifra cambiada', est.cifra, 0], ['estilista acepta objeto inventado', est.objeto, 0],
  ['estilista acepta NPC de otra escena', est.npc, 0], [`NPC nombrado >1 vez en una llegada (${m.llegadas} llegadas)`, m.multi, tope],
];
let fallos = 0;
console.log(`probar-narracion: ${PARTIDAS} partidas × ${TURNOS} turnos`);
for (const [nombre, valor, max] of filas) {
  const bien = valor <= max;
  if (!bien) fallos += 1;
  console.log(`  ${bien ? 'ok ' : 'MAL'} ${nombre}: ${valor}${max ? ` (tope ${max})` : ''}`);
}
console.log(`  info estilista: ${descartes.intentos} intentos, ${descartes.usados} usados, ${descartes.iguales} iguales; descartes por motivo ${JSON.stringify(descartes.descartados)}`);
for (const x of ejemplos) console.log(`      · ${x}`);
console.log(fallos ? `\n${fallos} métrica(s) fuera de límite.` : '\nOK');
process.exit(fallos ? 1 : 0);
