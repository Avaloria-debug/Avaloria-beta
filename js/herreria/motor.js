// Herrería: reglas puras y deterministas (sin DOM, sin azar, sin IA). Toda la lógica de temperatura, golpes,
// tratamiento, acabado, errores, evaluación, maestrías y descubrimientos vive acá; la pantalla solo la dibuja.
// Estado del personaje: `estado.ext.herreria` (se guarda con la partida). Inventario: `estado.inventario`.
import DATOS from '../../data/herreria/herreria.json.js';

export const SECTORES = 12;
export const TECNICAS = Object.freeze(['calentamiento', 'forjado', 'tratamiento', 'acabado']);
export const TECNICA_DE = Object.freeze({ calentamiento: 'calentamiento', forjado: 'forjado', templado: 'tratamiento', afilado: 'acabado', pulido: 'acabado', ensamblaje: 'acabado' });
export const NOMBRE_ETAPA = Object.freeze({ calentamiento: 'Calentamiento', forjado: 'Forjado', templado: 'Templado', afilado: 'Afilado', pulido: 'Pulido', ensamblaje: 'Ensamblaje' });
const CELDAS = { afilado: 10, pulido: 18 };
const UMBRAL_EXCESO = { afilado: 1.35, pulido: 1.5 };
const ETAPAS_FORJA = new Set(['calentamiento', 'forjado']);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 1000) / 1000;
const copia = (v) => structuredClone(v);

export function datos() { return DATOS; }

// ---------- Estado del personaje ----------
export function estadoInicial(d = DATOS) {
  return {
    version: 1,
    conocidos: Object.entries(d.disenos).filter(([, x]) => x.inicial).map(([id]) => id),
    variantes: [],
    maestrias: Object.fromEntries(TECNICAS.map((t) => [t, { nivel: 0, xp: 0 }])),
    repeticiones: {},
    trabajos: [],
    activo: null,
    contador: 0,
    ultimo: null,
  };
}

/** Normaliza lo guardado (o crea el estado) y enfría todas las piezas: salir o recargar enfría la pieza (§13). */
export function cargar(h, d = DATOS) {
  const base = estadoInicial(d);
  if (!h || typeof h !== 'object') return base;
  const x = { ...base, ...copia(h) };
  x.conocidos = [...new Set([...(x.conocidos ?? []), ...base.conocidos])].filter((id) => d.disenos[id]);
  x.maestrias = Object.fromEntries(TECNICAS.map((t) => [t, { nivel: h.maestrias?.[t]?.nivel ?? 0, xp: h.maestrias?.[t]?.xp ?? 0 }]));
  x.trabajos = (x.trabajos ?? []).filter((t) => t && (d.disenos[t.disenoId] || d.formasBase[t.formaBase]));
  for (const t of x.trabajos) enfriar(t, d);
  if (!x.trabajos.some((t) => t.id === x.activo)) x.activo = null;
  return x;
}

function enfriar(t, d) {
  if (t.temp > d.ambiente || t.enFragua) {
    t.temp = d.ambiente;
    t.enFragua = false;
    if (t.mini?.fase === 'agua') t.mini.fase = 'calentar';
  }
}

export function factor(h, tecnica, d = DATOS) {
  return 1 + (h.maestrias?.[tecnica]?.nivel ?? 0) * d.maestria.ampliacionPorNivel;
}

// ---------- Inventario real del personaje ----------
export const contar = (inv, id) => (inv ?? []).filter((i) => i.objetoId === id && !i.herreria).length;

export function faltantes(inv, materiales) {
  return Object.entries(materiales).filter(([id, n]) => contar(inv, id) < n).map(([id, n]) => ({ objetoId: id, faltan: n - contar(inv, id) }));
}

function consumir(inv, materiales) {
  const out = [...inv];
  for (const [id, n] of Object.entries(materiales)) {
    for (let k = 0; k < n; k++) {
      const i = out.findIndex((x) => x.objetoId === id && !x.herreria);
      if (i < 0) throw new Error(`falta ${id}`);
      out.splice(i, 1);
    }
  }
  return out;
}

// ---------- Formas ----------
function objetivoDe(forma, diseno, opciones) {
  const obj = copia(forma.objetivo);
  for (const [k, op] of Object.entries(diseno?.opciones ?? {})) {
    const v = opciones?.[k] ?? op.defecto;
    const [a, b] = op.sectores;
    for (let i = a; i <= b; i++) obj[op.vista][i] = r2(Math.max(0.2, obj[op.vista][i] + (v - op.defecto) * op.delta));
  }
  return obj;
}

function metalPrincipal(materiales, d) {
  return Object.keys(materiales).find((id) => d.materiales[id]?.metal) ?? null;
}

/** Sectores prioritarios: los tres con más metal de sobra en la vista actual (orientan, no obligan). */
export function prioritarios(t) {
  const v = t.vista;
  return t.perfil[v].map((h, i) => [i, h - t.objetivo[v][i]]).filter(([, e]) => e > 0.3).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i]) => i);
}

export function errorForma(t) {
  let s = 0;
  for (const v of ['cara', 'canto']) for (let i = 0; i < SECTORES; i++) s += Math.abs(t.perfil[v][i] - t.objetivo[v][i]);
  return s / (SECTORES * 2);
}

// ---------- Temperatura ----------
/** Color del metal según su temperatura (señal principal, §3). */
export function colorTemp(T) {
  const p = [[20, [70, 70, 74]], [450, [78, 62, 60]], [600, [120, 30, 22]], [750, [170, 32, 20]], [850, [210, 60, 22]], [950, [240, 110, 30]], [1050, [252, 170, 50]], [1150, [255, 220, 120]], [1300, [255, 250, 225]]];
  if (T <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (T <= p[i][0]) {
      const [t0, c0] = p[i - 1]; const [t1, c1] = p[i];
      const k = (T - t0) / (t1 - t0);
      return c0.map((c, j) => Math.round(c + (c1[j] - c) * k));
    }
  }
  return p[p.length - 1][1];
}

function rangoEfectivo(h, mat, d) {
  const f = factor(h, 'calentamiento', d);
  const [a, b] = mat.rango; const c = (a + b) / 2; const m = ((b - a) / 2) * f;
  return [c - m, c + m];
}

// ---------- Acciones ----------
/**
 * Aplica una acción. Pura: no modifica sus argumentos.
 * ctx: { usosDe(objetoId) } para entregar el objeto con sus usos.
 * @returns {{ h, inventario, eventos: object[], error?: string }}
 */
export function aplicar(hEntrada, invEntrada, accion, ctx = {}, d = DATOS) {
  const h = copia(hEntrada);
  let inv = [...(invEntrada ?? [])];
  const ev = [];
  const rechazo = (error) => ({ h: hEntrada, inventario: invEntrada, eventos: [], error });
  const t = h.trabajos.find((x) => x.id === h.activo) ?? null;

  // Acciones con número: si llega dos veces (doble toque, reintento) se ignora (§14).
  if (t && Number.isInteger(accion.n)) {
    if (accion.n <= t.seq) return rechazo('repetida');
    t.seq = accion.n;
  }

  switch (accion.tipo) {
    case 'iniciar': {
      if (h.trabajos.length >= d.maxTrabajos) return rechazo('Hay demasiados trabajos sin terminar en el taller.');
      const exp = accion.experimento ?? null;
      let diseno = null; let forma; let materiales; let etapas; let disenoId = null; let formaBase;
      if (exp?.formaBase) {
        forma = d.formasBase[exp.formaBase];
        if (!forma) return rechazo('Forma desconocida.');
        materiales = Object.fromEntries(Object.entries(exp.materiales ?? {}).filter(([id, n]) => d.materiales[id] && n > 0));
        if (!metalPrincipal(materiales, d)) return rechazo('Hace falta al menos un metal.');
        etapas = [...forma.etapas];
        formaBase = exp.formaBase;
      } else {
        disenoId = accion.disenoId;
        diseno = d.disenos[disenoId];
        if (!diseno || !h.conocidos.includes(disenoId)) return rechazo('Ese diseño no se conoce.');
        forma = d.formasBase[diseno.formaBase];
        materiales = { ...diseno.materiales };
        etapas = [...diseno.etapas];
        formaBase = diseno.formaBase;
      }
      const opciones = {};
      for (const [k, op] of Object.entries(diseno?.opciones ?? {})) {
        const [lo, hi] = exp ? op.experimental : [op.min, op.max];
        opciones[k] = clamp(Math.round(Number(accion.opciones?.[k] ?? op.defecto)), lo, hi);
      }
      const falta = faltantes(inv, materiales);
      if (falta.length) return rechazo('Faltan materiales.');
      inv = consumir(inv, materiales); // se consumen al iniciar (§13)
      h.contador += 1;
      const metal = metalPrincipal(materiales, d);
      const nuevo = {
        id: `t${h.contador}`, disenoId, formaBase, experimento: Boolean(exp), opciones, material: metal, materiales,
        etapas, etapa: 0, temp: d.ambiente, enFragua: false, calentado: false, recalentamientos: 0, entradas: 0, quemado: 0,
        vista: 'cara', perfil: { cara: Array(SECTORES).fill(forma.inicio.cara), canto: Array(SECTORES).fill(forma.inicio.canto) },
        objetivo: objetivoDe(forma, diseno, opciones), golpes: { total: 0, enRango: 0, utiles: 0, fallados: 0 },
        frio: Array(SECTORES).fill(0), excesos: [], defectos: [], puntajes: {}, mini: null, tiempo: 0, pausa: null, seq: 0, extra: 0,
      };
      h.trabajos.push(nuevo);
      h.activo = nuevo.id;
      ev.push({ tipo: 'iniciado', id: nuevo.id });
      return { h, inventario: inv, eventos: ev };
    }
    case 'activar': {
      if (!h.trabajos.some((x) => x.id === accion.id)) return rechazo('No existe ese trabajo.');
      h.activo = accion.id;
      return { h, inventario: inv, eventos: ev };
    }
    case 'salir': {
      if (t) enfriar(t, d);
      h.activo = null;
      return { h, inventario: inv, eventos: ev };
    }
    case 'abandonar': {
      const id = accion.id ?? h.activo;
      h.trabajos = h.trabajos.filter((x) => x.id !== id);
      if (h.activo === id) h.activo = null;
      ev.push({ tipo: 'abandonado', id });
      return { h, inventario: inv, eventos: ev };
    }
    case 'aprender': {
      if (!d.disenos[accion.disenoId]) return rechazo('Diseño desconocido.');
      if (!h.conocidos.includes(accion.disenoId)) h.conocidos.push(accion.disenoId);
      ev.push({ tipo: 'aprendido', disenoId: accion.disenoId });
      return { h, inventario: inv, eventos: ev };
    }
    default: break;
  }

  if (!t) return rechazo('No hay un trabajo activo.');
  const mat = d.materiales[t.material];
  const etapa = t.etapas[t.etapa];

  if (accion.tipo === 'retomar') {
    if (!t.pausa) return { h, inventario: inv, eventos: ev };
    const req = { [t.pausa.objetoId]: t.pausa.cantidad };
    if (faltantes(inv, req).length) return rechazo('Todavía falta material.');
    inv = consumir(inv, req);
    reparar(t, d);
    t.pausa = null;
    ev.push({ tipo: 'retomado' });
    return { h, inventario: inv, eventos: ev };
  }
  if (t.pausa) return rechazo('El trabajo está en pausa: falta material.');

  switch (accion.tipo) {
    case 'tick': {
      const dt = clamp(Number(accion.dt) || 0, 0, 1);
      t.tiempo = r2(t.tiempo + dt);
      if (t.enFragua) {
        t.temp = r2(d.fragua.temperatura - (d.fragua.temperatura - t.temp) * Math.exp(-d.fragua.ritmo * mat.calentamiento * dt));
      } else {
        const k = t.mini?.fase === 'agua' ? 1.6 : mat.enfriamiento;
        t.temp = r2(d.ambiente + (t.temp - d.ambiente) * Math.exp(-k * dt));
      }
      if (t.mini?.fase === 'agua') t.mini.tAgua = r2(t.mini.tAgua + dt);
      if (t.temp > mat.quema) {
        const antes = t.quemado;
        t.quemado = r2(t.quemado + dt);
        if (antes < d.quemado.grave && t.quemado >= d.quemado.grave) errorGrave(t, inv, d, ev, 'quemado', 'Metal quemado: hace falta material para recuperar la pieza.');
        if (t.quemado >= d.quemado.extremo) return arruinar(h, inv, t, 'El metal se quemó por completo.', ev, d, ctx);
      }
      if (ETAPAS_FORJA.has(etapa) && etapa === 'calentamiento' && t.temp >= rangoEfectivo(h, mat, d)[0]) {
        t.calentado = true;
        t.etapa += 1;
        ev.push({ tipo: 'etapa', etapa: t.etapas[t.etapa] });
      }
      return { h, inventario: inv, eventos: ev };
    }
    case 'fragua': {
      if (!ETAPAS_FORJA.has(etapa) && !(etapa === 'templado' && t.mini?.fase !== 'agua')) return rechazo('Ahora no se usa la fragua.');
      t.enFragua = !t.enFragua;
      if (t.enFragua && ETAPAS_FORJA.has(etapa)) {
        t.entradas += 1;
        if (t.entradas > 1) {
          t.recalentamientos += 1;
          if (t.recalentamientos === mat.maxRecalentamientos + 1) defecto(t, 'moderado', 'grano', 'Demasiados recalentamientos: el grano del metal se engrosó.', ev);
          if (t.recalentamientos >= mat.maxRecalentamientos + d.agotamiento) return arruinar(h, inv, t, 'El metal quedó agotado de tanto recalentarlo.', ev, d, ctx);
        }
      }
      ev.push({ tipo: t.enFragua ? 'aFragua' : 'aYunque' });
      return { h, inventario: inv, eventos: ev };
    }
    case 'girar': {
      if (!ETAPAS_FORJA.has(etapa)) return rechazo('Ahora no se gira la pieza.');
      t.vista = t.vista === 'cara' ? 'canto' : 'cara';
      ev.push({ tipo: 'giro', vista: t.vista });
      return { h, inventario: inv, eventos: ev };
    }
    case 'golpe': return golpe(h, inv, t, mat, accion, ev, d, ctx);
    case 'terminar': {
      if (ETAPAS_FORJA.has(etapa)) {
        if (t.golpes.total === 0) return rechazo('La pieza todavía no se trabajó.');
        puntuarForja(h, t, mat, d);
        t.etapa = t.etapas.indexOf('forjado') + 1;
        t.enFragua = false;
      } else if (etapa === 'afilado' || etapa === 'pulido') {
        t.puntajes[etapa] = puntajeCobertura(h, t, etapa, d);
        t.etapa += 1;
      } else return rechazo('Esta etapa termina sola.');
      return avanzar(h, inv, t, ev, d, ctx);
    }
    case 'sumergir': {
      if (etapa !== 'templado' || t.mini?.fase === 'agua') return rechazo('No corresponde.');
      t.enFragua = false;
      t.mini = { ...(t.mini ?? {}), fase: 'agua', tAgua: 0, tempSumergido: t.temp };
      ev.push({ tipo: 'sumergido' });
      return { h, inventario: inv, eventos: ev };
    }
    case 'retirar': {
      if (etapa !== 'templado' || t.mini?.fase !== 'agua') return rechazo('No corresponde.');
      puntuarTemplado(h, t, mat, ev, d);
      t.etapa += 1;
      return avanzar(h, inv, t, ev, d, ctx);
    }
    case 'frotar': {
      if (etapa !== 'afilado' && etapa !== 'pulido') return rechazo('No corresponde.');
      const i = Math.floor(Number(accion.celda));
      if (!(i >= 0 && i < t.mini.celdas.length)) return rechazo('Fuera de la pieza.');
      const antes = t.mini.celdas[i];
      t.mini.celdas[i] = r2(antes + clamp(Number(accion.cantidad) || 0, 0, 0.25));
      if (antes <= UMBRAL_EXCESO[etapa] && t.mini.celdas[i] > UMBRAL_EXCESO[etapa]) ev.push({ tipo: 'exceso', celda: i });
      return { h, inventario: inv, eventos: ev };
    }
    case 'fijar': {
      if (etapa !== 'ensamblaje') return rechazo('No corresponde.');
      const partes = partesDe(t, d);
      const p = partes.find((x) => x.id === accion.parte);
      if (!p || t.mini.fijadas.some((f) => f.parte === p.id)) return rechazo('Parte inválida.');
      const esperado = partes[t.mini.fijadas.length].id;
      const x = clamp(Number(accion.x) || 0, 0, 1);
      t.mini.fijadas.push({ parte: p.id, x: r2(x), orden: esperado === p.id });
      if (esperado !== p.id) defecto(t, 'leve', `orden_${p.id}`, `${p.rotulo} fijado fuera de orden.`, ev);
      ev.push({ tipo: 'fijado', parte: p.id, error: r2(Math.abs(x - p.x)) });
      if (t.mini.fijadas.length === partes.length) {
        t.puntajes.ensamblaje = puntajeEnsamblaje(h, t, partes, d);
        t.etapa += 1;
        return avanzar(h, inv, t, ev, d, ctx);
      }
      return { h, inventario: inv, eventos: ev };
    }
    default: return rechazo('Acción desconocida.');
  }
}

function partesDe(t, d) {
  return t.disenoId ? d.disenos[t.disenoId].partes ?? [] : [];
}

function defecto(t, gravedad, clave, texto, ev) {
  if (t.defectos.some((x) => x.clave === clave)) return;
  t.defectos.push({ clave, gravedad, texto });
  ev.push({ tipo: 'defecto', gravedad, texto });
}

// Error grave: exige material adicional; si no hay en el inventario, el trabajo se pausa (§9).
function errorGrave(t, inv, d, ev, clave, texto) {
  defecto(t, 'grave', `${clave}_${t.defectos.length}`, texto, ev);
  t.pausa = { motivo: 'material', objetoId: t.material, cantidad: 1, reparacion: clave };
  t.enFragua = false;
  ev.push({ tipo: 'pausa', objetoId: t.material, hay: contar(inv, t.material) > 0 });
}

function reparar(t, d) {
  // El quemado acumulado no se borra: una segunda quemadura larga arruina la pieza.
  const forma = t.pausa.reparacion;
  if (forma === 'fisura') {
    t.frio = t.frio.map(() => 0);
    for (const v of ['cara', 'canto']) t.perfil[v] = t.perfil[v].map((x, i) => Math.max(x, t.objetivo[v][i] * 0.8));
  }
  t.temp = d.ambiente;
  t.extra += 1;
}

function golpe(h, inv, t, mat, accion, ev, d, ctx) {
  const etapa = t.etapas[t.etapa];
  if (!ETAPAS_FORJA.has(etapa)) return { h: h, inventario: inv, eventos: [], error: 'Ahora no se forja.' };
  if (t.enFragua) return { h, inventario: inv, eventos: [], error: 'La pieza está en la fragua.' };
  t.golpes.total += 1;
  if (accion.x === null || accion.x === undefined || !(accion.x >= 0 && accion.x < SECTORES)) {
    t.golpes.fallados += 1;
    ev.push({ tipo: 'fallo' });
    return { h, inventario: inv, eventos: ev };
  }
  const [a, b] = rangoEfectivo(h, mat, d);
  const i = Math.floor(accion.x);
  const v = t.vista; const o = v === 'cara' ? 'canto' : 'cara';
  let k = 1; let estadoT = 'bien';
  if (t.temp < a) { k = 0.35; estadoT = 'frio'; } else if (t.temp > b) { k = 1.15; estadoT = 'caliente'; } else t.golpes.enRango += 1;
  if (t.perfil[v][i] > t.objetivo[v][i] + 0.05) t.golpes.utiles += 1;
  const dd = d.golpe.deformacion * mat.deformacion * k;
  for (const [j, w] of [[i, 1], [i - 1, d.golpe.vecinos], [i + 1, d.golpe.vecinos]]) {
    if (j < 0 || j >= SECTORES) continue;
    t.perfil[v][j] = r2(Math.max(d.golpe.minimo, t.perfil[v][j] - dd * w));
    t.perfil[o][j] = r2(t.perfil[o][j] + dd * w * d.golpe.redistribucion);
  }
  ev.push({ tipo: 'golpe', sector: i, temp: estadoT });
  if (estadoT === 'frio') {
    t.frio[i] += 1;
    defecto(t, 'leve', 'frio', 'Golpes con el metal frío: deja marcas y tensiones.', ev);
    if (t.frio[i] >= d.golpe.golpesFrioFisura) errorGrave(t, inv, d, ev, 'fisura', `Fisura en el sector ${i + 1}: hace falta material para soldarla.`);
  }
  const tol = d.golpe.excesoGrave * factor(h, 'forjado', d);
  if (t.perfil[v][i] < t.objetivo[v][i] - tol && !t.excesos.includes(`${v}${i}`)) {
    t.excesos.push(`${v}${i}`);
    defecto(t, 'moderado', `exceso_${v}${i}`, `Exceso de golpes en ${v === 'cara' ? 'la cara' : 'el canto'}, sector ${i + 1}: quedó adelgazado.`, ev);
  }
  return { h, inventario: inv, eventos: ev };
}

function puntuarForja(h, t, mat, d) {
  const g = t.golpes;
  const exceso = Math.max(0, t.recalentamientos - mat.maxRecalentamientos);
  if (t.etapas.includes('calentamiento')) t.puntajes.calentamiento = Math.round(clamp((g.enRango / Math.max(1, g.total)) * 100 - exceso * 8 - t.quemado * 5, 0, 100));
  const forma = clamp(1 - errorForma(t) / (d.tolerancias.forma * 0.5 * factor(h, 'forjado', d)), 0, 1) * 100;
  const precision = (g.utiles / Math.max(1, g.total)) * 100;
  t.puntajes.forjado = Math.round(forma * 0.75 + precision * 0.25);
}

function puntuarTemplado(h, t, mat, ev, d) {
  const f = factor(h, 'tratamiento', d);
  const [ta, tb] = mat.templado.temperatura; const [sa, sb] = mat.templado.segundos;
  const cT = (ta + tb) / 2; const mT = ((tb - ta) / 2) * f;
  const cS = (sa + sb) / 2; const mS = ((sb - sa) / 2) * f;
  const dT = Math.max(0, Math.abs(t.mini.tempSumergido - cT) - mT);
  const dS = Math.max(0, Math.abs(t.mini.tAgua - cS) - mS);
  const s1 = clamp(1 - dT / d.tolerancias.templadoGrados, 0, 1);
  const s2 = clamp(1 - dS / d.tolerancias.templadoSegundos, 0, 1);
  t.puntajes.templado = Math.round(((s1 + s2) / 2) * 100);
  if (t.mini.tempSumergido < cT - mT - 60) defecto(t, 'moderado', 'temple_frio', 'Se templó demasiado fría: el filo quedó blando.', ev);
  if (t.mini.tempSumergido > cT + mT + 120) defecto(t, 'moderado', 'temple_caliente', 'Se templó demasiado caliente: quedaron tensiones.', ev);
  if (t.mini.tAgua < cS - mS - 1) defecto(t, 'leve', 'temple_corto', 'Se retiró del agua demasiado pronto.', ev);
  if (t.mini.tAgua > cS + mS + 2) defecto(t, 'moderado', 'temple_largo', 'Quedó demasiado tiempo en el agua: está quebradiza.', ev);
  t.mini = null;
  t.temp = d.ambiente;
}

function puntajeCobertura(h, t, etapa, d) {
  const tol = d.tolerancias.cobertura * factor(h, 'acabado', d);
  const c = t.mini.celdas;
  const s = c.reduce((acc, v) => acc + clamp(1 - Math.abs(v - 1) / tol, 0, 1), 0) / c.length;
  const exceso = c.filter((v) => v > UMBRAL_EXCESO[etapa]).length;
  if (exceso) defecto(t, 'leve', `exceso_${etapa}`, etapa === 'afilado' ? 'Se insistió de más en parte del filo.' : 'Quedaron rayas por pulir de más.', []);
  const sinTrabajo = c.filter((v) => v < 0.4).length;
  if (sinTrabajo > c.length / 3) defecto(t, 'leve', `falta_${etapa}`, etapa === 'afilado' ? 'Parte del filo quedó sin afilar.' : 'Quedaron zonas opacas.', []);
  t.mini = null;
  return Math.round(s * 100);
}

function puntajeEnsamblaje(h, t, partes, d) {
  const tol = d.tolerancias.ensamblaje * factor(h, 'acabado', d);
  const s = t.mini.fijadas.reduce((acc, f) => {
    const p = partes.find((x) => x.id === f.parte);
    return acc + clamp(1 - Math.abs(f.x - p.x) / tol, 0, 1) * (f.orden ? 1 : 0.7);
  }, 0) / partes.length;
  t.mini = null;
  return Math.round(s * 100);
}

// Prepara la etapa siguiente o cierra el trabajo.
function avanzar(h, inv, t, ev, d, ctx) {
  const etapa = t.etapas[t.etapa];
  if (!etapa) return finalizar(h, inv, t, ev, d, ctx);
  if (etapa === 'templado') t.mini = { fase: 'calentar', tAgua: 0, tempSumergido: null };
  else if (etapa === 'afilado' || etapa === 'pulido') t.mini = { celdas: Array(CELDAS[etapa]).fill(0) };
  else if (etapa === 'ensamblaje') {
    if (!partesDe(t, d).length) { t.etapa += 1; return avanzar(h, inv, t, ev, d, ctx); }
    t.mini = { fijadas: [] };
  }
  ev.push({ tipo: 'etapa', etapa });
  return { h, inventario: inv, eventos: ev };
}

export function rangoDe(p, d = DATOS) {
  let r = d.rangos[0][1];
  for (const [min, nombre] of d.rangos) if (p >= min) r = nombre;
  return r;
}

function ganarXp(h, t, puntajes, d, mult = 1) {
  const clave = t.disenoId ?? `forma:${t.formaBase}`;
  const rep = h.repeticiones[clave] ?? 0;
  const comp = t.disenoId ? d.disenos[t.disenoId].complejidad : 2;
  const xp = {};
  for (const [etapa, p] of Object.entries(puntajes)) {
    const tec = TECNICA_DE[etapa];
    const m = h.maestrias[tec];
    // Experiencia decreciente: piezas fáciles para el nivel actual rinden cada vez menos (§11).
    const facil = comp * 2 <= m.nivel;
    const dec = facil ? d.maestria.decaimiento ** rep : 1;
    const g = Math.round(d.maestria.xpPorEtapa * (0.3 + p / 100) * (0.5 + comp / 2) * dec * mult);
    xp[tec] = (xp[tec] ?? 0) + g;
    m.xp += g;
    while (m.nivel < d.maestria.nivelMax && m.xp >= d.maestria.xpBase * (m.nivel + 1)) { m.xp -= d.maestria.xpBase * (m.nivel + 1); m.nivel += 1; }
  }
  h.repeticiones[clave] = rep + 1;
  return xp;
}

function cerrar(h, t) {
  h.trabajos = h.trabajos.filter((x) => x.id !== t.id);
  h.activo = null;
}

function arruinar(h, inv, t, motivo, ev, d) {
  const xp = ganarXp(h, t, { ...t.puntajes, forjado: t.puntajes.forjado ?? 0 }, d, 0.25);
  const resultado = { arruinado: true, motivo, nombre: nombreDe(t, d), defectos: t.defectos, consumidos: consumidosDe(t), xp, tiempo: t.tiempo };
  h.ultimo = resultado;
  cerrar(h, t);
  ev.push({ tipo: 'resultado', resultado });
  return { h, inventario: inv, eventos: ev };
}

function consumidosDe(t) {
  const c = { ...t.materiales };
  if (t.extra) c[t.material] = (c[t.material] ?? 0) + t.extra;
  return c;
}

function nombreDe(t, d) {
  return t.disenoId ? d.disenos[t.disenoId].nombre : `Ensayo: ${d.formasBase[t.formaBase].nombre.toLowerCase()}`;
}

function igualesMateriales(a, b) {
  const ka = Object.keys(a).filter((k) => a[k] > 0); const kb = Object.keys(b).filter((k) => b[k] > 0);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
}

function finalizar(h, inv, t, ev, d, ctx) {
  const pesos = t.disenoId ? d.disenos[t.disenoId].pesos : Object.fromEntries(t.etapas.map((e) => [e, e === 'forjado' ? 45 : 15]));
  let suma = 0; let w = 0;
  for (const [etapa, p] of Object.entries(t.puntajes)) { const k = pesos[etapa] ?? 10; suma += p * k; w += k; }
  const pen = t.defectos.reduce((a, x) => a + (x.gravedad === 'grave' ? d.penalizacion.grave : x.gravedad === 'moderado' ? d.penalizacion.moderado : 0), 0);
  const puntaje = Math.round(clamp(w ? suma / w - pen : 0, 0, 100));
  const xp = ganarXp(h, t, t.puntajes, d);
  const etapas = t.etapas.filter((e) => t.puntajes[e] !== undefined).map((e) => ({ etapa: e, nombre: NOMBRE_ETAPA[e], puntaje: t.puntajes[e] }));
  let disenoId = t.disenoId; let descubrimiento = null; let variante = null;

  if (t.experimento && !t.disenoId) {
    const hallado = Object.entries(d.disenos).find(([, x]) => x.descubrible && x.descubrible.formaBase === t.formaBase && igualesMateriales(x.descubrible.materiales, t.materiales) && puntaje >= x.descubrible.minPuntaje);
    if (hallado) {
      disenoId = hallado[0];
      if (!h.conocidos.includes(disenoId)) { h.conocidos.push(disenoId); descubrimiento = { tipo: 'diseno', id: disenoId, nombre: hallado[1].nombre }; }
    }
  } else if (t.experimento && t.disenoId) {
    const vh = Object.entries(d.variantes).find(([, x]) => x.diseno === t.disenoId && t.opciones[x.opcion] === x.valor && puntaje >= x.minPuntaje);
    if (vh) {
      variante = { id: vh[0], ...vh[1] };
      if (!h.variantes.includes(vh[0])) { h.variantes.push(vh[0]); descubrimiento = { tipo: 'variante', id: vh[0], nombre: vh[1].nombre }; }
    }
  }
  // Variante ya descubierta: se reproduce al repetir sus condiciones, también fuera de un ensayo.
  if (!variante && t.disenoId) {
    const vh = Object.entries(d.variantes).find(([id, x]) => h.variantes.includes(id) && x.diseno === t.disenoId && t.opciones[x.opcion] === x.valor && puntaje >= x.minPuntaje);
    if (vh) variante = { id: vh[0], ...vh[1] };
  }

  const rango = rangoDe(puntaje, d);
  let objeto = null;
  if (disenoId) {
    const dis = d.disenos[disenoId];
    const opUsos = Object.entries(dis.opciones ?? {}).reduce((a, [k, op]) => a + ((t.opciones[k] ?? op.defecto) - op.defecto) * (op.usos ?? 0), 0);
    const base = Number(ctx.usosDe?.(dis.objetoId)) || 3;
    const usos = Math.max(1, Math.round(base * (0.5 + puntaje / 100)) + opUsos + (variante?.usos ?? 0));
    objeto = { objetoId: dis.objetoId, usosRestantes: usos, herreria: { calidad: puntaje, rango, diseno: disenoId, nombre: variante?.nombre ?? dis.nombre, rasgos: [...(variante?.rasgos ?? [])], opciones: { ...t.opciones }, defectos: t.defectos.filter((x) => x.gravedad !== 'leve').map((x) => x.texto) } };
    inv = [...inv, objeto];
  }
  const resultado = {
    arruinado: false, nombre: objeto ? objeto.herreria.nombre : nombreDe(t, d), objeto, puntaje: objeto ? puntaje : null, rango: objeto ? rango : null,
    motivo: objeto ? null : 'El ensayo no coincidió con ningún diseño: no da un objeto utilizable.', puntajeEnsayo: puntaje,
    etapas, defectos: t.defectos, consumidos: consumidosDe(t), xp, descubrimiento, tiempo: t.tiempo,
  };
  h.ultimo = resultado;
  cerrar(h, t);
  ev.push({ tipo: 'resultado', resultado });
  return { h, inventario: inv, eventos: ev };
}

/** Ofertas de diseños con NPC del mundo presentes en la escena (§12). */
export function ofertasDisponibles(h, presentes, d = DATOS) {
  const ids = new Set((presentes ?? []).map((n) => n.id));
  return d.ofertas.filter((o) => ids.has(o.npcId) && !h.conocidos.includes(o.disenoId));
}

/** Planos que el personaje lleva y enseñan un diseño que aún no conoce. */
export function planosDisponibles(h, inv, d = DATOS) {
  return Object.entries(d.planos ?? {}).filter(([obj, dis]) => (inv ?? []).some((i) => i.objetoId === obj) && !h.conocidos.includes(dis)).map(([objetoId, disenoId]) => ({ objetoId, disenoId }));
}
