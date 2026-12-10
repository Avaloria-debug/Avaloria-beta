// Herrería: menú del taller y pantalla de trabajo (2D, canvas pixelado, mouse y toque).
// Solo dibuja y traduce gestos en acciones; las reglas están en motor.js.
import * as M from './motor.js';

const D = M.datos();
const W = 320; const H = 180;
const PX0 = 70; const SW = 15; const PX1 = PX0 + SW * M.SECTORES; // pieza sobre el yunque
const YUNQUE = 120; const ESCALA = 13; const AGUA_X = 268;
const MAT = (id) => D.materiales[id]?.nombre ?? id;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

const CSS = `
#taller{position:absolute;inset:0;z-index:90;display:none;flex-direction:column;background:var(--bg);color:var(--ink);font-family:var(--font-ui);padding:calc(var(--safe-top) + 10px) 12px calc(var(--safe-bottom) + 10px);overflow:auto}
#taller.activo{display:flex}
#taller h2{font-size:.8rem;letter-spacing:.28em;text-transform:uppercase;color:var(--gold);margin:0}
#taller h3{font-size:.66rem;letter-spacing:.2em;text-transform:uppercase;color:var(--ink-soft);margin:16px 0 6px;font-weight:400}
.tl-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
.tl-card{border:1px solid var(--line);background:rgba(255,255,255,.02);padding:10px;margin-bottom:8px;font-size:.78rem;line-height:1.45}
.tl-card b{color:var(--gold);font-weight:400}
.tl-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}
.tl-b{border:1px solid var(--line-strong);background:transparent;color:var(--gold);min-height:40px;padding:6px 12px;font:inherit;font-size:.66rem;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
.tl-b:disabled{opacity:.4;cursor:default}
.tl-b.on{background:rgba(199,152,75,.16)}
.tl-b.peligro{color:var(--danger-soft)}
.tl-falta{color:var(--danger-soft)}
.tl-ok{color:var(--ok)}
.tl-step{display:inline-flex;align-items:center;gap:4px}
.tl-step span{min-width:2.2em;text-align:center}
.tl-bar{height:6px;background:var(--surface-3);margin-top:3px}
.tl-bar i{display:block;height:100%;background:var(--gold-dim)}
#tl-trabajo{display:none;flex-direction:column;gap:8px;flex:1;min-height:0}
#tl-trabajo.activo{display:flex}
#tl-canvas{width:100%;max-width:960px;align-self:center;aspect-ratio:16/9;image-rendering:pixelated;border:1px solid var(--line);touch-action:none;background:#090b09;cursor:crosshair}
#tl-estado{min-height:2.6em;font-size:.76rem;color:var(--ink-soft);text-align:center}
#tl-etapas{display:flex;gap:4px;justify-content:center;flex-wrap:wrap;font-size:.6rem;letter-spacing:.1em;text-transform:uppercase}
#tl-etapas span{padding:3px 6px;border:1px solid var(--line);color:var(--ink-faint)}
#tl-etapas span.act{border-color:var(--gold);color:var(--gold)}
#tl-etapas span.hecha{color:var(--ink-soft)}
#tl-controles{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
#tl-controles .tl-b{min-height:48px;flex:1 1 30%;max-width:220px}
@media (min-width:700px){#taller{padding:16px 24px}}
`;

export function crearTaller(api) {
  // api: { contenedor, obtener(), fijar(estado), guardar(), silencio(), presentes(estado), dinero: { total, conTotal, formato }, usosDe(id), alSalir() }
  const raiz = document.createElement('section');
  raiz.id = 'taller';
  raiz.setAttribute('aria-label', 'Taller de herrería');
  raiz.innerHTML = `<div id="tl-menu"></div>
    <div id="tl-trabajo">
      <div class="tl-top"><h2 id="tl-titulo">Forja</h2><button class="tl-b" id="tl-pausa">Pausar y salir</button></div>
      <div id="tl-etapas"></div>
      <canvas id="tl-canvas" width="${W}" height="${H}" role="img" aria-label="Fragua, yunque y pieza"></canvas>
      <div id="tl-estado" aria-live="polite"></div>
      <div id="tl-controles"></div>
    </div>`;
  const estilo = document.createElement('style');
  estilo.textContent = CSS;
  document.head.append(estilo);
  (api.contenedor ?? document.body).append(raiz);
  const $ = (s) => raiz.querySelector(s);
  const cv = $('#tl-canvas'); const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;

  let h = null; let abierto = false; let enTrabajo = false;
  let n = 0; let acum = 0; let ultimoGuardado = 0; let ultimoT = 0; let raf = 0;
  let mira = null; let tocando = false; let martillo = 0; let parteSel = null; let ultimoFrote = null;
  const chispas = []; let mensaje = ''; let mensajeHasta = 0; let confirmar = null;
  const opcionesSel = {}; const exp = { forma: 'hoja', mats: {}, variar: '', valor: 0 };

  // ---------- Estado y guardado ----------
  const estado = () => api.obtener();
  const inventario = () => estado().inventario ?? [];
  const trabajo = () => h?.trabajos.find((t) => t.id === h.activo) ?? null;
  function persistir(estadoNuevo) {
    api.fijar(estadoNuevo);
    api.guardar();
    ultimoGuardado = performance.now();
  }
  function hacer(accion, { guardar = true } = {}) {
    const t = trabajo();
    const a = t && accion.tipo !== 'tick' && accion.tipo !== 'iniciar' ? { ...accion, n: Math.max(n, t.seq) + 1 } : accion;
    const r = M.aplicar(h, inventario(), a, { usosDe: api.usosDe });
    if (r.error) { if (r.error !== 'repetida' && accion.tipo !== 'tick') avisar(r.error); return r; }
    if (a.n) n = a.n;
    h = r.h;
    const e = estado();
    const nuevo = { ...e, inventario: r.inventario, ext: { ...(e.ext ?? {}), herreria: h } };
    if (guardar) persistir(nuevo); else api.fijar(nuevo);
    for (const ev of r.eventos) alEvento(ev);
    return r;
  }

  function avisar(texto, ms = 2600) { mensaje = texto; mensajeHasta = performance.now() + ms; pintarEstado(); }

  // ---------- Sonido (opcional; nunca la única señal) ----------
  let audio = null;
  function sonar(tipo) {
    if (api.silencio?.()) return;
    try {
      audio = audio ?? new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(); const v = audio.createGain(); const t0 = audio.currentTime;
      const conf = { golpe: [880, 'square', 0.09, 0.12], frio: [420, 'square', 0.08, 0.1], agua: [180, 'sawtooth', 0.05, 0.5], fragua: [110, 'triangle', 0.05, 0.25], defecto: [200, 'sawtooth', 0.06, 0.25] }[tipo];
      if (!conf) return;
      o.type = conf[1]; o.frequency.setValueAtTime(conf[0], t0); o.frequency.exponentialRampToValueAtTime(conf[0] / 2, t0 + conf[3]);
      v.gain.setValueAtTime(conf[2], t0); v.gain.exponentialRampToValueAtTime(0.001, t0 + conf[3]);
      o.connect(v).connect(audio.destination); o.start(t0); o.stop(t0 + conf[3]);
    } catch { /* sin audio */ }
  }

  function alEvento(ev) {
    const t = trabajo();
    if (ev.tipo === 'golpe') {
      martillo = 1;
      const c = t ? M.colorTemp(t.temp) : [200, 200, 200];
      const x = PX0 + ev.sector * SW + SW / 2;
      const y = YUNQUE - (t ? t.perfil[t.vista][ev.sector] * ESCALA : 10);
      const k = ev.temp === 'frio' ? 3 : 10;
      for (let i = 0; i < k; i++) chispas.push({ x, y, vx: Math.cos(i * 2.4) * (1 + (i % 3)), vy: -1.5 - (i % 4) * 0.6, vida: 22 + (i % 5) * 4, c });
      sonar(ev.temp === 'frio' ? 'frio' : 'golpe');
      if (ev.temp === 'frio') avisar('El metal está frío: el golpe apenas lo mueve.');
    }
    if (ev.tipo === 'fallo') avisar('El golpe no dio en la pieza.', 1200);
    if (ev.tipo === 'aFragua') sonar('fragua');
    if (ev.tipo === 'sumergido') sonar('agua');
    if (ev.tipo === 'defecto') { sonar('defecto'); avisar(ev.texto, 3500); }
    if (ev.tipo === 'exceso') avisar('Ahí ya se insistió de más.', 1500);
    if (ev.tipo === 'etapa') { avisar(`Etapa: ${M.NOMBRE_ETAPA[ev.etapa]}. ${AYUDA[ev.etapa] ?? ''}`, 4000); parteSel = null; pintarControles(); }
    if (ev.tipo === 'pausa') { avisar(ev.hay ? 'Hace falta material para seguir. Retomá desde el taller.' : 'Falta material: el trabajo queda en pausa hasta conseguirlo.', 4000); setTimeout(() => volverAlMenu(), 900); }
    if (ev.tipo === 'resultado') setTimeout(() => volverAlMenu(), 400);
    if (ev.tipo === 'giro') pintarControles();
  }

  const AYUDA = {
    calentamiento: 'Meté la pieza en la fragua hasta que tome color de trabajo.',
    forjado: 'Golpeá donde sobra metal; girá la pieza para trabajar el canto.',
    templado: 'Calentá al color justo, sumergí y retirá cuando el agua se calme.',
    afilado: 'Recorré el filo contra la piedra, parejo y sin insistir.',
    pulido: 'Frotá las zonas opacas hasta que brillen, sin rayar.',
    ensamblaje: 'Elegí una parte y fijala en su lugar, en el orden correcto.',
  };

  // ---------- Menú del taller ----------
  function pintarMenu() {
    const inv = inventario();
    const e = estado();
    const conocidos = h.conocidos.map((id) => [id, D.disenos[id]]);
    const tr = h.trabajos;
    const ofertas = M.ofertasDisponibles(h, api.presentes(e));
    const planos = M.planosDisponibles(h, inv);
    const reqTxt = (mats) => Object.entries(mats).map(([id, k]) => { const hay = M.contar(inv, id); return `<span class="${hay >= k ? 'tl-ok' : 'tl-falta'}">${esc(MAT(id))} ${hay}/${k}</span>`; }).join(' · ');
    const u = h.ultimo;
    const sobrantes = u ? Object.keys(u.consumidos).map((id) => `${esc(MAT(id))}: quedan ${M.contar(inv, id)}`).join(' · ') : '';
    $('#tl-menu').innerHTML = `
      <div class="tl-top"><h2>Taller de herrería</h2><button class="tl-b" id="tl-volver">← Volver</button></div>
      ${mensaje && performance.now() < mensajeHasta ? `<div class="tl-card">${esc(mensaje)}</div>` : ''}
      ${u ? `<h3>Último trabajo</h3><div class="tl-card">
        <b>${esc(u.nombre)}</b> — ${u.arruinado ? '<span class="tl-falta">arruinado</span>' : u.objeto ? `${u.puntaje}/100 · <b>${esc(u.rango)}</b>` : '<span class="tl-falta">sin objeto</span>'}<br>
        ${u.motivo ? `${esc(u.motivo)}<br>` : ''}
        ${(u.etapas ?? []).map((x) => `${esc(x.nombre)}: ${x.puntaje}`).join(' · ')}<br>
        ${u.descubrimiento ? `<span class="tl-ok">Descubrimiento: ${esc(u.descubrimiento.nombre)}</span><br>` : ''}
        ${u.defectos.length ? `Defectos: ${u.defectos.map((x) => esc(x.texto)).join(' ')}<br>` : 'Sin defectos.<br>'}
        Consumido: ${Object.entries(u.consumidos).map(([id, k]) => `${esc(MAT(id))} ×${k}`).join(', ')}. ${sobrantes}<br>
        Experiencia: ${Object.entries(u.xp).map(([k, v]) => `${k} +${v}`).join(' · ')} · ${Math.round(u.tiempo)} s de trabajo
        <div class="tl-row"><button class="tl-b" data-a="olvidar">Entendido</button></div></div>` : ''}
      ${tr.length ? `<h3>Trabajos en curso</h3>${tr.map((t) => `<div class="tl-card"><b>${esc(t.disenoId ? D.disenos[t.disenoId].nombre : `Ensayo: ${D.formasBase[t.formaBase].nombre}`)}</b> — ${esc(M.NOMBRE_ETAPA[t.etapas[t.etapa]] ?? '')}
        ${t.pausa ? `<br><span class="tl-falta">En pausa: falta ${esc(MAT(t.pausa.objetoId))} (${M.contar(inv, t.pausa.objetoId)}/${t.pausa.cantidad}).</span>` : '<br>La pieza está fría: habrá que recalentarla.'}
        <div class="tl-row"><button class="tl-b" data-a="retomar" data-id="${t.id}" ${t.pausa && M.contar(inv, t.pausa.objetoId) < t.pausa.cantidad ? 'disabled' : ''}>Retomar</button>
        <button class="tl-b peligro" data-a="abandonar" data-id="${t.id}">${confirmar === t.id ? '¿Seguro? Se pierde todo' : 'Abandonar'}</button></div></div>`).join('')}` : ''}
      <h3>Diseños conocidos</h3>
      ${conocidos.map(([id, x]) => {
        const falta = M.faltantes(inv, x.materiales).length > 0;
        const ops = Object.entries(x.opciones ?? {}).map(([k, op]) => { const v = opcionesSel[id]?.[k] ?? op.defecto; return `<span class="tl-step">${esc(op.rotulo)}: <button class="tl-b" data-a="op" data-id="${id}" data-k="${k}" data-d="-1" aria-label="Menos">−</button><span>${v > 0 ? '+' : ''}${v}</span><button class="tl-b" data-a="op" data-id="${id}" data-k="${k}" data-d="1" aria-label="Más">+</button></span>`; }).join('');
        const vars = Object.entries(D.variantes).filter(([vid, v]) => v.diseno === id && h.variantes.includes(vid)).map(([, v]) => esc(v.nombre));
        return `<div class="tl-card"><b>${esc(x.nombre)}</b> · complejidad ${x.complejidad} · ${esc(x.duracion)}<br>${reqTxt(x.materiales)}<br>Etapas: ${x.etapas.map((s) => M.NOMBRE_ETAPA[s]).join(', ')}
          ${vars.length ? `<br>Variantes conocidas: ${vars.join(', ')}` : ''}
          <div class="tl-row">${ops}<button class="tl-b" data-a="forjar" data-id="${id}" ${falta || tr.length >= D.maxTrabajos ? 'disabled' : ''}>Forjar</button></div></div>`;
      }).join('')}
      <h3>Experimentar</h3>
      <div class="tl-card">Elegí una forma base y materiales sin conocer la receta, o variá un diseño conocido más allá de sus límites. Consume los materiales y no garantiza un resultado útil.
        <div class="tl-row">Forma: ${Object.entries(D.formasBase).map(([id, f]) => `<button class="tl-b ${exp.forma === id && !exp.variar ? 'on' : ''}" data-a="forma" data-id="${id}">${esc(f.nombre)}</button>`).join('')}</div>
        <div class="tl-row">${Object.keys(D.materiales).map((id) => `<span class="tl-step">${esc(MAT(id))} (${M.contar(inv, id)}): <button class="tl-b" data-a="mat" data-id="${id}" data-d="-1" aria-label="Menos">−</button><span>${exp.mats[id] ?? 0}</span><button class="tl-b" data-a="mat" data-id="${id}" data-d="1" aria-label="Más">+</button></span>`).join('')}</div>
        <div class="tl-row"><button class="tl-b" data-a="probar" ${!exp.variar && Object.entries(exp.mats).some(([id, k]) => k > 0 && D.materiales[id].metal) && M.faltantes(inv, exp.mats).length === 0 && tr.length < D.maxTrabajos ? '' : 'disabled'}>Probar forma</button></div>
        ${conocidos.some(([, x]) => x.opciones) ? `<div class="tl-row">Variar: ${conocidos.filter(([, x]) => x.opciones).map(([id, x]) => `<button class="tl-b ${exp.variar === id ? 'on' : ''}" data-a="variar" data-id="${id}">${esc(x.nombre)}</button>`).join('')}</div>
        ${exp.variar ? (() => { const x = D.disenos[exp.variar]; const [k, op] = Object.entries(x.opciones)[0]; return `<div class="tl-row"><span class="tl-step">${esc(op.rotulo)}: <button class="tl-b" data-a="vval" data-d="-1">−</button><span>${exp.valor > 0 ? '+' : ''}${exp.valor}</span><button class="tl-b" data-a="vval" data-d="1">+</button></span> (${op.experimental[0]} a +${op.experimental[1]}) · ${reqTxt(x.materiales)}<button class="tl-b" data-a="ensayar" data-k="${k}" ${M.faltantes(inv, x.materiales).length || tr.length >= D.maxTrabajos ? 'disabled' : ''}>Ensayar</button></div>`; })() : ''}` : ''}
      </div>
      ${ofertas.length || planos.length ? `<h3>Aprender diseños</h3>${ofertas.map((o) => { const npc = api.presentes(e).find((p) => p.id === o.npcId); const precio = o.precio.cantidad * (o.precio.moneda === 'plata' ? 100 : o.precio.moneda === 'oro' ? 10000 : 1); return `<div class="tl-card">${esc(npc?.nombre ?? o.npcId)} ofrece el diseño de <b>${esc(D.disenos[o.disenoId].nombre)}</b> por ${esc(api.dinero.formato(precio))}.<div class="tl-row"><button class="tl-b" data-a="comprar" data-id="${o.id}" ${api.dinero.total(e.jugador) < precio ? 'disabled' : ''}>Comprar</button></div></div>`; }).join('')}
        ${planos.map((p) => `<div class="tl-card">Lleva un plano: <b>${esc(D.disenos[p.disenoId].nombre)}</b>.<div class="tl-row"><button class="tl-b" data-a="estudiar" data-id="${p.disenoId}">Estudiar plano</button></div></div>`).join('')}` : ''}
      <h3>Maestrías</h3>
      <div class="tl-card">${M.TECNICAS.map((t) => { const m = h.maestrias[t]; const top = D.maestria.xpBase * (m.nivel + 1); return `${t[0].toUpperCase()}${t.slice(1)} · nivel ${m.nivel}<div class="tl-bar"><i style="width:${m.nivel >= D.maestria.nivelMax ? 100 : Math.round((m.xp / top) * 100)}%"></i></div>`; }).join('')}</div>
      <h3>Materiales en la mochila</h3>
      <div class="tl-card">${Object.keys(D.materiales).map((id) => `${esc(MAT(id))}: ${M.contar(inv, id)}`).join(' · ')}<br><span style="color:var(--ink-faint)">Se consiguen con los comerciantes del mundo.</span></div>`;
  }

  raiz.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const { a, id, k } = b.dataset; const dd = Number(b.dataset.d);
    if (a !== 'abandonar') confirmar = null;
    if (a === 'op') { const op = D.disenos[id].opciones[k]; opcionesSel[id] = { ...(opcionesSel[id] ?? {}) }; opcionesSel[id][k] = Math.min(op.max, Math.max(op.min, (opcionesSel[id][k] ?? op.defecto) + dd)); }
    if (a === 'forjar') { if (!hacer({ tipo: 'iniciar', disenoId: id, opciones: opcionesSel[id] ?? {} }).error) return entrarTrabajo(); }
    if (a === 'forma') { exp.forma = id; exp.variar = ''; }
    if (a === 'mat') exp.mats[id] = Math.max(0, Math.min(4, (exp.mats[id] ?? 0) + dd));
    if (a === 'probar') { if (!hacer({ tipo: 'iniciar', experimento: { formaBase: exp.forma, materiales: { ...exp.mats } } }).error) { exp.mats = {}; return entrarTrabajo(); } }
    if (a === 'variar') { exp.variar = exp.variar === id ? '' : id; exp.valor = 0; }
    if (a === 'vval') { const op = Object.values(D.disenos[exp.variar].opciones)[0]; exp.valor = Math.min(op.experimental[1], Math.max(op.experimental[0], exp.valor + dd)); }
    if (a === 'ensayar') { if (!hacer({ tipo: 'iniciar', disenoId: exp.variar, experimento: {}, opciones: { [k]: exp.valor } }).error) return entrarTrabajo(); }
    if (a === 'retomar') {
      hacer({ tipo: 'activar', id });
      if (trabajo()?.pausa && hacer({ tipo: 'retomar' }).error) return pintarMenu();
      return entrarTrabajo();
    }
    if (a === 'abandonar') {
      if (confirmar !== id) { confirmar = id; return pintarMenu(); }
      confirmar = null; hacer({ tipo: 'abandonar', id });
    }
    if (a === 'comprar') {
      const o = D.ofertas.find((x) => x.id === id); const e = estado();
      const precio = o.precio.cantidad * (o.precio.moneda === 'plata' ? 100 : o.precio.moneda === 'oro' ? 10000 : 1);
      const total = api.dinero.total(e.jugador);
      if (total < precio) { avisar('No alcanza el dinero.'); return pintarMenu(); }
      api.fijar({ ...e, jugador: api.dinero.conTotal(e.jugador, total - precio) });
      hacer({ tipo: 'aprender', disenoId: o.disenoId });
      avisar(`Aprendió el diseño de ${D.disenos[o.disenoId].nombre}.`);
    }
    if (a === 'estudiar') { hacer({ tipo: 'aprender', disenoId: id }); avisar(`Aprendió el diseño de ${D.disenos[id].nombre}.`); }
    if (a === 'olvidar') { h = { ...h, ultimo: null }; const e = estado(); persistir({ ...e, ext: { ...(e.ext ?? {}), herreria: h } }); }
    if (abierto && !enTrabajo) pintarMenu();
  });
  $('#tl-menu').addEventListener('click', (ev) => { if (ev.target.id === 'tl-volver') cerrar(); });

  // ---------- Pantalla de trabajo ----------
  function entrarTrabajo() {
    enTrabajo = true; n = trabajo()?.seq ?? 0; parteSel = null; mira = null;
    $('#tl-menu').style.display = 'none';
    $('#tl-trabajo').classList.add('activo');
    const t = trabajo();
    $('#tl-titulo').textContent = t.disenoId ? D.disenos[t.disenoId].nombre : `Ensayo: ${D.formasBase[t.formaBase].nombre}`;
    avisar(`${M.NOMBRE_ETAPA[t.etapas[t.etapa]]}. ${AYUDA[t.etapas[t.etapa]]}`, 4000);
    pintarControles();
    ultimoT = performance.now(); acum = 0;
    cancelAnimationFrame(raf); raf = requestAnimationFrame(bucle);
  }
  function volverAlMenu() {
    if (trabajo()) hacer({ tipo: 'salir' });
    enTrabajo = false; cancelAnimationFrame(raf);
    $('#tl-trabajo').classList.remove('activo');
    $('#tl-menu').style.display = '';
    if (abierto) pintarMenu();
  }
  $('#tl-pausa').addEventListener('click', volverAlMenu);

  function pintarControles() {
    const t = trabajo(); const c = $('#tl-controles');
    if (!t) { c.innerHTML = ''; return; }
    const et = t.etapas[t.etapa];
    const forja = et === 'calentamiento' || et === 'forjado';
    let html = '';
    if (forja) html = `<button class="tl-b ${t.enFragua ? 'on' : ''}" data-c="fragua">${t.enFragua ? 'Sacar de la fragua (F)' : 'A la fragua (F)'}</button><button class="tl-b" data-c="girar">Girar: ver ${t.vista === 'cara' ? 'canto' : 'cara'} (G)</button><button class="tl-b" data-c="terminar">Terminar forjado</button>`;
    else if (et === 'templado') html = t.mini?.fase === 'agua' ? '<button class="tl-b" data-c="retirar">Retirar del agua</button>' : `<button class="tl-b ${t.enFragua ? 'on' : ''}" data-c="fragua">${t.enFragua ? 'Sacar de la fragua (F)' : 'A la fragua (F)'}</button><button class="tl-b" data-c="sumergir">Sumergir</button>`;
    else if (et === 'afilado' || et === 'pulido') html = `<button class="tl-b" data-c="terminar">Terminar ${et}</button>`;
    else if (et === 'ensamblaje') html = M.datos().disenos[t.disenoId].partes.slice().sort((a, b) => a.rotulo.localeCompare(b.rotulo)).map((p) => { const hecha = t.mini.fijadas.some((f) => f.parte === p.id); return `<button class="tl-b ${parteSel === p.id ? 'on' : ''}" data-c="parte" data-p="${p.id}" ${hecha ? 'disabled' : ''}>${esc(p.rotulo)}${hecha ? ' ✓' : ''}</button>`; }).join('');
    c.innerHTML = html;
    $('#tl-etapas').innerHTML = t.etapas.map((s, i) => `<span class="${i === t.etapa ? 'act' : i < t.etapa ? 'hecha' : ''}">${M.NOMBRE_ETAPA[s]}</span>`).join('');
  }
  $('#tl-controles').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-c]');
    if (!b || b.disabled) return;
    const c = b.dataset.c;
    if (c === 'parte') { parteSel = b.dataset.p; avisar('Tocá la pieza donde va la parte.', 2000); pintarControles(); return; }
    hacer({ tipo: c });
    pintarControles();
  });

  function pintarEstado() {
    const t = trabajo();
    const txt = performance.now() < mensajeHasta ? mensaje : (t ? AYUDA[t.etapas[t.etapa]] ?? '' : '');
    const el = $('#tl-estado');
    if (el.textContent !== txt) el.textContent = txt;
  }

  // Coordenadas del canvas a partir del puntero.
  function aCanvas(ev, desplazar) {
    const r = cv.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * W;
    const y = ((ev.clientY - r.top) / r.height) * H - (desplazar ? 26 : 0); // guía desplazada sobre el dedo
    return { x, y, dentro: ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom };
  }
  function enZonaPieza(p, t) {
    const alto = Math.max(...t.perfil[t.vista]) * ESCALA + 14;
    return p.x >= PX0 - 10 && p.x <= PX1 + 10 && p.y >= YUNQUE - alto && p.y <= YUNQUE + 6;
  }
  function golpear(p) {
    const t = trabajo();
    if (!t || t.enFragua) return;
    const sobre = p.x >= PX0 && p.x < PX1 && enZonaPieza(p, t);
    hacer({ tipo: 'golpe', x: sobre ? (p.x - PX0) / SW : null });
  }
  function accionPuntero(p, fin) {
    const t = trabajo(); if (!t) return;
    const et = t.etapas[t.etapa];
    if (et === 'calentamiento' || et === 'forjado') { if (fin) golpear(p); return; }
    if ((et === 'afilado' || et === 'pulido') && !fin) frotar(p, t, et);
    if (et === 'ensamblaje' && fin && parteSel) {
      if (p.x < PX0 - 10 || p.x > PX1 + 10) return;
      hacer({ tipo: 'fijar', parte: parteSel, x: Math.min(1, Math.max(0, (p.x - PX0) / (PX1 - PX0))) });
      parteSel = null; pintarControles();
    }
  }
  function frotar(p, t, et) {
    const prev = ultimoFrote; ultimoFrote = p;
    if (!prev) return;
    const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
    if (dist < 1) return;
    let celda;
    if (et === 'afilado') { if (p.y < YUNQUE - 40 || p.y > YUNQUE + 14 || p.x < PX0 || p.x >= PX1) return; celda = Math.floor(((p.x - PX0) / (PX1 - PX0)) * t.mini.celdas.length); }
    else { const gx = Math.floor(((p.x - PX0) / (PX1 - PX0)) * 6); const gy = Math.floor(((p.y - (YUNQUE - 45)) / 45) * 3); if (gx < 0 || gx > 5 || gy < 0 || gy > 2) return; celda = gy * 6 + gx; }
    hacer({ tipo: 'frotar', celda, cantidad: Math.min(0.25, dist / 60) }, { guardar: false });
  }
  cv.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    cv.setPointerCapture?.(ev.pointerId);
    const tactil = ev.pointerType !== 'mouse';
    const p = aCanvas(ev, tactil);
    ultimoFrote = null;
    if (tactil) { tocando = true; mira = p; return; } // apuntar arrastrando; golpea al soltar
    mira = p; accionPuntero(p, true);
  });
  cv.addEventListener('pointermove', (ev) => {
    const tactil = ev.pointerType !== 'mouse';
    const p = aCanvas(ev, tactil);
    mira = p;
    if ((tactil && tocando) || (!tactil && ev.buttons)) accionPuntero(p, false);
  });
  cv.addEventListener('pointerup', (ev) => {
    const tactil = ev.pointerType !== 'mouse';
    if (tactil && tocando) {
      tocando = false;
      const p = aCanvas(ev, true);
      if (p.dentro) accionPuntero(p, true); // soltar fuera de la zona cancela
    }
    if (ultimoFrote) { ultimoFrote = null; persistir(estado()); }
    if (tactil) mira = null;
  });
  cv.addEventListener('pointercancel', () => { tocando = false; mira = null; ultimoFrote = null; });
  cv.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') mira = null; });
  document.addEventListener('keydown', (ev) => {
    if (!abierto || !enTrabajo || ev.repeat) return;
    const k = ev.key.toLowerCase();
    const t = trabajo(); if (!t) return;
    if (k === 'f') { hacer({ tipo: 'fragua' }); pintarControles(); }
    if (k === 'g') { hacer({ tipo: 'girar' }); pintarControles(); }
    if (k === ' ' && mira) { ev.preventDefault(); golpear(mira); }
    if (k === 'escape') volverAlMenu();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && enTrabajo) volverAlMenu(); });

  // ---------- Bucle: reloj determinista en pasos de 0,1 s ----------
  function bucle(ahora) {
    if (!enTrabajo) return;
    const dt = Math.min(0.5, (ahora - ultimoT) / 1000); ultimoT = ahora; acum += dt;
    let cambio = false;
    while (acum >= 0.1 && trabajo() && !trabajo().pausa) {
      acum -= 0.1;
      const antes = trabajo().enFragua;
      hacer({ tipo: 'tick', dt: 0.1 }, { guardar: false });
      cambio = true;
      if (trabajo() && trabajo().enFragua !== antes) pintarControles();
    }
    if (cambio && ahora - ultimoGuardado > 2000 && trabajo()) persistir(estado());
    if (!enTrabajo) return;
    dibujar(ahora);
    pintarEstado();
    raf = requestAnimationFrame(bucle);
  }

  // ---------- Dibujo (pixel art procedural) ----------
  function rect(x, y, w, hh, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(hh)); }
  function dibujar(ahora) {
    const t = trabajo(); if (!t) return;
    const et = t.etapas[t.etapa];
    const f = Math.floor(ahora / 120);
    rect(0, 0, W, H, '#0b0d0a');
    for (let y = 0; y < 100; y += 10) for (let x = (y / 10) % 2 ? 0 : 10; x < W; x += 20) rect(x, y, 19, 9, '#11140f'); // pared
    rect(0, 150, W, 30, '#16130e');
    // Fragua
    rect(6, 90, 54, 60, '#3a2a22'); rect(10, 96, 46, 30, '#120c09');
    for (let i = 0; i < 9; i++) { const hh = 6 + ((f + i * 3) % 7) * 2; rect(12 + i * 5, 126 - hh, 4, hh, ['#7a1d10', '#c2461b', '#f08a2a', '#ffd27a'][(f + i) % 4]); }
    for (let i = 0; i < 3; i++) { const y = 80 - ((f * 2 + i * 23) % 70); rect(24 + i * 8 + Math.sin((f + i) / 3) * 3, y, 6, 4, `rgba(120,120,110,${0.25 - (80 - y) / 400})`); }
    // Yunque
    rect(PX0 - 6, YUNQUE, PX1 - PX0 + 12, 7, '#4a4d52'); rect(PX0 + 50, YUNQUE + 7, 80, 8, '#3b3e42'); rect(PX0 + 70, YUNQUE + 15, 40, 20, '#34373b'); rect(PX0 + 55, YUNQUE + 35, 70, 6, '#2b2d30');
    // Cubo de agua
    rect(AGUA_X, 118, 44, 32, '#3d2c1d'); rect(AGUA_X + 3, 121, 38, 8, '#1d3a4a');
    // Tabla de colores del herrero: el rango de trabajo del material (señal para aprender, sin números)
    const mat = D.materiales[t.material];
    const rango = et === 'templado' ? mat.templado.temperatura : mat.rango;
    for (let i = 0; i < 40; i++) { const T = 300 + i * 25; rect(100 + i * 3, 6, 3, 5, rgb(M.colorTemp(T))); if (T >= rango[0] && T <= rango[1]) rect(100 + i * 3, 12, 3, 1, '#c7984b'); }
    const col = M.colorTemp(t.temp);
    const brillo = Math.max(0, Math.min(1, (t.temp - 500) / 700));
    if (t.enFragua) {
      rect(14, 110, 38, 5, rgb(col)); rect(14, 108, 38, 2, rgb(col, 0.5 * brillo));
    } else if (et === 'templado' && t.mini?.fase === 'agua') {
      rect(AGUA_X + 6, 112, 32, 4, rgb(col));
      const [s1, s2] = mat.templado.segundos;
      const burb = Math.max(0, Math.round(10 * (1 - t.mini.tAgua / (s2 + 1.5))));
      for (let i = 0; i < burb; i++) rect(AGUA_X + 5 + ((i * 7 + f) % 34), 118 - ((f * 3 + i * 5) % 14), 2, 2, 'rgba(220,230,240,.8)');
      if (t.mini.tAgua < s1) rect(AGUA_X + 8, 100 - (f % 10), 28, 3, 'rgba(200,200,200,.25)');
    } else {
      dibujarPieza(t, et, col, brillo);
    }
    // Chispas
    for (let i = chispas.length - 1; i >= 0; i--) {
      const c = chispas[i]; c.x += c.vx; c.y += c.vy; c.vy += 0.15; c.vida -= 1;
      rect(c.x, c.y, 1.5, 1.5, rgb(c.c, Math.max(0, c.vida / 30)));
      if (c.vida <= 0) chispas.splice(i, 1);
    }
    // Martillo / guía de impacto
    if (mira && (et === 'calentamiento' || et === 'forjado') && !t.enFragua) {
      const sub = martillo > 0 ? 0 : 10; martillo = Math.max(0, martillo - 0.2);
      rect(mira.x - 1, mira.y - 1, 3, 3, '#c7984b');
      rect(mira.x - 7, mira.y - 12 - sub, 14, 8, '#7d8085'); rect(mira.x + 6, mira.y - 10 - sub, 22, 3, '#6b4a2c');
      if (tocando) { rect(mira.x, mira.y + 4, 1, 20, 'rgba(199,152,75,.4)'); }
    } else if (mira && et === 'ensamblaje' && parteSel) {
      rect(mira.x - 1, YUNQUE - 40, 2, 46, 'rgba(199,152,75,.7)');
    } else if (mira && (et === 'afilado' || et === 'pulido')) {
      rect(mira.x - 6, mira.y - 3, 12, 6, et === 'afilado' ? '#6c6f66' : '#a8875a');
    }
    // Vista actual
    if (et === 'calentamiento' || et === 'forjado') { g.fillStyle = '#8e897a'; g.font = '7px monospace'; g.fillText(t.vista === 'cara' ? 'CARA' : 'CANTO', PX1 - 18, YUNQUE + 30); }
  }

  function dibujarPieza(t, et, col, brillo) {
    const forja = et === 'calentamiento' || et === 'forjado';
    const v = forja ? t.vista : 'cara';
    const prio = forja ? new Set(M.prioritarios(t)) : new Set();
    for (let i = 0; i < M.SECTORES; i++) {
      const hh = t.perfil[v][i] * ESCALA;
      const x = PX0 + i * SW;
      if (brillo > 0) rect(x - 1, YUNQUE - hh - 2, SW + 2, hh + 2, rgb(col, 0.25 * brillo));
      rect(x, YUNQUE - hh, SW, hh, rgb(col));
      rect(x, YUNQUE - hh, SW, 1, rgb(col.map((c) => Math.min(255, c + 40))));
      if (forja) {
        const oy = YUNQUE - t.objetivo[v][i] * ESCALA;
        for (let k = 0; k < SW; k += 3) rect(x + k, oy, 2, 1, 'rgba(199,152,75,.75)'); // forma objetivo
        if (prio.has(i)) rect(x + SW / 2 - 2, YUNQUE - hh - 8, 4, 3, 'rgba(199,152,75,.9)');
      }
    }
    if (et === 'afilado') t.mini.celdas.forEach((val, i) => { const w = (PX1 - PX0) / t.mini.celdas.length; rect(PX0 + i * w, YUNQUE - 3, w - 1, 3, val > 1.35 ? '#b0543a' : `rgb(${90 + Math.min(1, val) * 150},${90 + Math.min(1, val) * 150},${100 + Math.min(1, val) * 150})`); });
    if (et === 'pulido') t.mini.celdas.forEach((val, i) => { const gx = i % 6; const gy = Math.floor(i / 6); const w = (PX1 - PX0) / 6; rect(PX0 + gx * w, YUNQUE - 45 + gy * 15, w - 1, 14, val > 1.5 ? 'rgba(150,60,40,.45)' : `rgba(30,30,28,${Math.max(0, 0.7 - val * 0.7)})`); });
    if (et === 'ensamblaje') {
      for (const p of D.disenos[t.disenoId].partes) rect(PX0 + p.x * (PX1 - PX0) - 1, YUNQUE + 2, 2, 3, 'rgba(199,152,75,.5)'); // marcas de alineación
      for (const fj of t.mini.fijadas) rect(PX0 + fj.x * (PX1 - PX0) - 3, YUNQUE - 26, 6, 26, '#6b4a2c');
    }
  }

  // ---------- Abrir / cerrar ----------
  function abrir() {
    const e = estado();
    h = M.cargar(e.ext?.herreria); // enfría lo que quedó de antes (salir o recargar)
    persistir({ ...e, ext: { ...(e.ext ?? {}), herreria: h } });
    abierto = true; enTrabajo = false; mensaje = '';
    raiz.classList.add('activo');
    $('#tl-trabajo').classList.remove('activo'); $('#tl-menu').style.display = '';
    pintarMenu();
  }
  function cerrar() {
    if (enTrabajo) volverAlMenu();
    abierto = false; raiz.classList.remove('activo');
    api.alSalir?.();
  }
  return { abrir, cerrar, abierto: () => abierto };
}
