// Pruebas de la herrería (js/herreria/motor.js): flujo completo, determinismo, interrupciones, errores,
// pausa por material, descubrimientos, maestrías. Uso: node tools/probar-herreria.mjs
import assert from 'node:assert/strict';
import * as M from '../js/herreria/motor.js';

const D = M.datos();
let fallos = 0;
const prueba = (nombre, fn) => {
  try { fn(); console.log(`  ok  ${nombre}`); } catch (e) { fallos += 1; console.log(`  MAL ${nombre}\n      ${e.message}`); }
};
const item = (id) => ({ objetoId: id, usosRestantes: null });
const inv0 = (n = { objeto_barra_hierro: 3, objeto_barra_acero: 2, objeto_madera_mango: 4 }) => Object.entries(n).flatMap(([id, k]) => Array.from({ length: k }, () => item(id)));
const ctx = { usosDe: () => 3 };

/** Un jugador simulado: `pericia` 0..1 (1 = preciso). Devuelve { h, inv, eventos, seq }. */
function jugar(h, inv, { disenoId = 'cuchillo', experimento = null, opciones = {}, pericia = 1, frio = false, hastaEtapa = null } = {}) {
  let n = 0; const eventos = [];
  const A = (accion) => {
    const r = M.aplicar(h, inv, accion.tipo === 'tick' || accion.tipo === 'iniciar' ? accion : { ...accion, n: ++n }, ctx);
    if (r.error && r.error !== 'repetida') throw new Error(`${accion.tipo}: ${r.error}`);
    h = r.h; inv = r.inventario; eventos.push(...r.eventos);
    return r;
  };
  const t = () => h.trabajos.find((x) => x.id === h.activo);
  const tick = (s) => { for (let k = 0; k < Math.round(s * 10); k++) A({ tipo: 'tick', dt: 0.1 }); };
  A({ tipo: 'iniciar', disenoId, experimento, opciones });
  const mat = D.materiales[t().material];
  // Forja
  let guard = 0;
  while (t() && ['calentamiento', 'forjado'].includes(t().etapas[t().etapa]) && guard++ < 2000) {
    const j = t();
    if (hastaEtapa === 'forjado' && j.golpes.total > 6) return { h, inv, eventos, n };
    if (!frio && j.temp < mat.rango[0] + 20) { A({ tipo: 'fragua' }); while (t().temp < mat.rango[1] - 60) tick(0.1); A({ tipo: 'fragua' }); continue; }
    const exceso = (v) => j.perfil[v].map((x, i) => [i, x - j.objetivo[v][i]]).sort((a, b) => b[1] - a[1])[0];
    const [i, e] = exceso(j.vista); const [, eo] = exceso(j.vista === 'cara' ? 'canto' : 'cara');
    if (e < 0.12 && eo < 0.12) { A({ tipo: 'terminar' }); break; }
    if (e < eo) { A({ tipo: 'girar' }); tick(0.4); continue; }
    A({ tipo: 'golpe', x: pericia >= 1 ? i + 0.5 : (i + 0.5 + (guard % 3) - 1 + 12) % 12 });
    if (t()?.pausa) return { h, inv, eventos, n };
    tick(0.7);
  }
  if (!t()) return { h, inv, eventos, n };
  // Templado
  if (t().etapas[t().etapa] === 'templado') {
    const [a, b] = mat.templado.temperatura; const [s1, s2] = mat.templado.segundos;
    if (t().temp < a) { A({ tipo: 'fragua' }); while (t().temp < (a + b) / 2) tick(0.1); A({ tipo: 'fragua' }); }
    while (t().temp > (a + b) / 2) tick(0.1);
    A({ tipo: 'sumergir' }); tick((s1 + s2) / 2); A({ tipo: 'retirar' });
  }
  for (const et of ['afilado', 'pulido']) {
    if (t()?.etapas[t().etapa] === et) {
      t().mini.celdas.forEach((_, c) => { for (let k = 0; k < 5; k++) A({ tipo: 'frotar', celda: c, cantidad: 0.2 }); });
      A({ tipo: 'terminar' });
    }
  }
  if (t()?.etapas[t().etapa] === 'ensamblaje') for (const p of D.disenos[t().disenoId].partes) A({ tipo: 'fijar', parte: p.id, x: p.x });
  return { h, inv, eventos, n };
}
const resultado = (r) => r.eventos.find((e) => e.tipo === 'resultado')?.resultado;

console.log('Herrería');
prueba('pieza sencilla excelente en menos de 6 minutos, materiales al iniciar y objeto con calidad', () => {
  const r = jugar(M.estadoInicial(), inv0());
  const res = resultado(r);
  assert.ok(res && res.objeto, 'sin objeto');
  assert.ok(res.puntaje >= 75, `puntaje ${res.puntaje}`);
  assert.ok(res.tiempo <= 360, `tiempo ${res.tiempo}s`);
  assert.equal(M.contar(r.inv, 'objeto_barra_hierro'), 2);
  assert.equal(M.contar(r.inv, 'objeto_madera_mango'), 3);
  const o = r.inv.find((x) => x.herreria);
  assert.equal(o.objetoId, 'objeto_cuchillo_cocina');
  assert.equal(o.herreria.rango, M.rangoDe(res.puntaje));
  console.log(`      cuchillo: ${res.puntaje} (${res.rango}) en ${Math.round(res.tiempo)} s`, JSON.stringify(res.etapas.map((e) => e.puntaje)));
});
prueba('pieza compleja (hacha) excelente en 6 minutos o menos', () => {
  const h = { ...M.estadoInicial(), conocidos: ['cuchillo', 'hacha'] };
  const res = resultado(jugar(h, inv0(), { disenoId: 'hacha' }));
  assert.ok(res.puntaje >= 75, `puntaje ${res.puntaje}`);
  assert.ok(res.tiempo <= 360, `tiempo ${res.tiempo}s`);
  console.log(`      hacha: ${res.puntaje} (${res.rango}) en ${Math.round(res.tiempo)} s`);
});
prueba('determinista: misma ejecución, mismo resultado', () => {
  const a = jugar(M.estadoInicial(), inv0(), { pericia: 0.5 }); const b = jugar(M.estadoInicial(), inv0(), { pericia: 0.5 });
  assert.deepEqual(a.h, b.h); assert.deepEqual(a.inv, b.inv);
});
prueba('mala ejecución da peor calidad', () => {
  const bien = resultado(jugar(M.estadoInicial(), inv0()));
  const mal = resultado(jugar(M.estadoInicial(), inv0(), { pericia: 0.5 }));
  assert.ok((mal.puntaje ?? 0) < bien.puntaje, `${mal.puntaje} vs ${bien.puntaje}`);
});
prueba('sin materiales no se puede iniciar ni se consume nada', () => {
  const inv = inv0({ objeto_barra_hierro: 0, objeto_madera_mango: 1 });
  const r = M.aplicar(M.estadoInicial(), inv, { tipo: 'iniciar', disenoId: 'cuchillo' }, ctx);
  assert.ok(r.error); assert.equal(r.inventario, inv);
});
prueba('diseño desconocido no se puede iniciar', () => {
  assert.ok(M.aplicar(M.estadoInicial(), inv0(), { tipo: 'iniciar', disenoId: 'daga' }, ctx).error);
});
prueba('una acción repetida (mismo número) se procesa una sola vez', () => {
  let { h, inv } = { h: M.estadoInicial(), inv: inv0() };
  ({ h, inventario: inv } = M.aplicar(h, inv, { tipo: 'iniciar', disenoId: 'cuchillo' }, ctx));
  const a = M.aplicar(h, inv, { tipo: 'golpe', x: 3.5, n: 1 }, ctx);
  const b = M.aplicar(a.h, a.inventario, { tipo: 'golpe', x: 3.5, n: 1 }, ctx);
  assert.equal(b.error, 'repetida');
  assert.deepEqual(b.h, a.h);
});
prueba('salir y recargar conserva el trabajo, enfría la pieza y no duplica materiales', () => {
  const r = jugar(M.estadoInicial(), inv0(), { hastaEtapa: 'forjado' });
  const guardado = JSON.parse(JSON.stringify(r.h));
  const t0 = guardado.trabajos[0];
  const h2 = M.cargar(guardado);
  const t1 = h2.trabajos[0];
  assert.equal(t1.temp, D.ambiente); assert.equal(t1.enFragua, false);
  assert.deepEqual(t1.perfil, t0.perfil); assert.equal(t1.golpes.total, t0.golpes.total);
  assert.equal(M.contar(r.inv, 'objeto_barra_hierro'), 2);
  // Al volver hay que recalentar: la entrada cuenta como recalentamiento.
  const a = M.aplicar(h2, r.inv, { tipo: 'fragua', n: r.n + 1 }, ctx);
  assert.equal(a.h.trabajos[0].recalentamientos, t0.recalentamientos + 1);
});
prueba('golpes en frío: defecto leve y luego fisura que exige material', () => {
  const r = jugar(M.estadoInicial(), inv0({ objeto_barra_hierro: 1, objeto_madera_mango: 1 }), { frio: true });
  const t = r.h.trabajos[0];
  assert.ok(t.pausa, 'no pausó');
  assert.ok(t.defectos.some((x) => x.gravedad === 'leve'));
  assert.ok(t.defectos.some((x) => x.gravedad === 'grave'));
  // Sin material: se rechaza retomar; con material, se consume una barra y sigue.
  assert.ok(M.aplicar(r.h, r.inv, { tipo: 'retomar' }, ctx).error);
  const conBarra = [...r.inv, item('objeto_barra_hierro')];
  const ok = M.aplicar(r.h, conBarra, { tipo: 'retomar' }, ctx);
  assert.ok(!ok.error); assert.equal(ok.h.trabajos[0].pausa, null);
  assert.equal(M.contar(ok.inventario, 'objeto_barra_hierro'), 0);
});
prueba('quemar el metal: grave y luego extremo arruina sin objeto', () => {
  let h = M.estadoInicial(); let inv = inv0();
  ({ h, inventario: inv } = M.aplicar(h, inv, { tipo: 'iniciar', disenoId: 'cuchillo' }, ctx));
  ({ h, inventario: inv } = M.aplicar(h, inv, { tipo: 'fragua', n: 1 }, ctx));
  for (let k = 0; k < 300 && !h.trabajos[0]?.pausa; k++) ({ h, inventario: inv } = M.aplicar(h, inv, { tipo: 'tick', dt: 0.1 }, ctx));
  assert.ok(h.trabajos[0].pausa, 'debía pausar por quemado');
  ({ h, inventario: inv } = M.aplicar(h, inv, { tipo: 'retomar' }, ctx));
  ({ h, inventario: inv } = M.aplicar(h, inv, { tipo: 'fragua', n: 2 }, ctx));
  let fin = null;
  for (let k = 0; k < 600 && !fin; k++) {
    const r = M.aplicar(h, inv, { tipo: 'tick', dt: 0.1 }, ctx); h = r.h; inv = r.inventario;
    fin = r.eventos.find((e) => e.tipo === 'resultado')?.resultado;
    if (h.trabajos[0]?.pausa) ({ h, inventario: inv } = M.aplicar(h, inv, { tipo: 'retomar' }, ctx));
  }
  assert.ok(fin?.arruinado, 'no se arruinó');
  assert.ok(!inv.some((x) => x.herreria));
});
prueba('experimentar: descubre un diseño oculto y queda como conocimiento', () => {
  const r = jugar(M.estadoInicial(), inv0(), { disenoId: null, experimento: { formaBase: 'punta', materiales: { objeto_barra_hierro: 1, objeto_madera_mango: 2 } } });
  const res = resultado(r);
  assert.equal(res.descubrimiento?.id, 'lanza');
  assert.ok(r.h.conocidos.includes('lanza'));
  assert.ok(r.inv.some((x) => x.objetoId === 'objeto_lanza'));
});
prueba('experimentar sin coincidencia: consume materiales y no entrega objeto', () => {
  const r = jugar(M.estadoInicial(), inv0(), { disenoId: null, experimento: { formaBase: 'punta', materiales: { objeto_barra_acero: 1 } } });
  const res = resultado(r);
  assert.equal(res.objeto, null); assert.ok(res.motivo);
  assert.equal(M.contar(r.inv, 'objeto_barra_acero'), 1);
});
prueba('variante: modificar un diseño conocido descubre la variante y se reproduce', () => {
  const r = jugar(M.estadoInicial(), inv0(), { experimento: {}, opciones: { ancho: -2 } });
  const res = resultado(r);
  assert.equal(res.descubrimiento?.id, 'cuchillo_fino');
  assert.deepEqual(r.inv.find((x) => x.herreria).herreria.rasgos, ['hoja fina']);
});
prueba('maestría: sube con el uso, amplía tolerancias y la repetición fácil rinde menos', () => {
  let h = M.estadoInicial(); let inv = inv0({ objeto_barra_hierro: 40, objeto_madera_mango: 40 });
  const xps = [];
  for (let k = 0; k < 14; k++) { const r = jugar(h, inv); h = r.h; inv = r.inv; xps.push(resultado(r).xp.forjado); }
  assert.ok(h.maestrias.forjado.nivel >= 2, `nivel ${h.maestrias.forjado.nivel}`);
  assert.ok(M.factor(h, 'forjado') > 1);
  assert.ok(xps.at(-1) < xps[0], `xp ${xps.join(',')}`);
});
prueba('abandonar un trabajo en pausa pierde pieza y materiales', () => {
  const r = jugar(M.estadoInicial(), inv0(), { hastaEtapa: 'forjado' });
  const a = M.aplicar(r.h, r.inv, { tipo: 'abandonar' }, ctx);
  assert.equal(a.h.trabajos.length, 0); assert.equal(M.contar(a.inventario, 'objeto_barra_hierro'), 2);
});

if (fallos) { console.log(`${fallos} prueba(s) fallaron`); process.exit(1); }
console.log('todas las pruebas pasaron');
