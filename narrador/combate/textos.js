// Fase 8: textos de economía. Primero t41 (amp.economia, A APROBAR); si falta la clave, los provisionales de acá.
// A APROBAR (prov): líneas de precio, compra, venta y avisos de sistema que t41 no trae.
import { sinRepetir } from '../historial.js';

export const TEXTOS_ECONOMIA = Object.freeze({
  prov: true,
  precio: ['«{producto}: {monto}», dice {npc}.', '«Eso te sale {monto}», dice {npc}.', '{npc} lo piensa. «{monto}.»', '«Por {producto} te pido {monto}», dice {npc}.', '{npc} hace la cuenta en voz baja. «{monto}, ni más ni menos.»'],
  compra: ['Pagás {monto} y {npc} te da {producto}.', '{npc} cuenta las monedas: {monto}. Te llevás {producto}.', 'Dejás {monto} sobre la mesa. {npc} te alcanza {producto}.'],
  venta: ['{npc} revisa la cosa y te da {monto}.', '«Te doy {monto}, ni uno más», dice {npc}, y paga.'],
  venta_no: ['{npc} niega con la cabeza. «Eso no vale nada.»', '«Eso no me sirve», dice {npc}, y te lo devuelve.', '{npc} lo mira un rato. «No pago por eso.»', '«No compro cosas así», dice {npc}.', '{npc} frunce la boca. «Eso no vale ni el trueque.»'],
  venta_nada: ['No tenés eso para vender.', 'Buscás en tus cosas. Eso no lo tenés.', 'Revisás tus cosas y no hay nada así para ofrecer.', 'Eso no está entre lo que llevás encima.', 'Tanteás la bolsa. No tenés nada de eso.'],
  nadie: ['Acá no hay nadie que venda eso.', 'Mirás alrededor. Nadie vende eso acá.', 'Preguntás con la mirada, pero nadie acá ofrece eso.', 'No hay puestos ni mostradores a la vista. Acá eso no se consigue.', 'Nadie responde. Acá no hay con quién tratar eso.'],
  pago_que: ['¿Pagar qué? No hay ninguna cuenta pendiente.', 'Nadie te está cobrando nada.', 'No hay precio sobre la mesa. ¿Qué querés pagar?', 'Sacás la mano de la bolsa y no sabés a quién dársela.', 'Por ahora no le debés nada a nadie.'],
  sin_dinero: ['Contás lo que tenés. No alcanza.', 'Revolvés la bolsa. Faltan monedas.', 'Tu bolsa no da para eso.', 'Contás de nuevo las monedas. Siguen sin alcanzar.', 'Te faltan monedas para cerrar eso.'],
  regateo_abre: ['{npc} se cruza de brazos. «A ver, ¿qué ofrecés?»', '«¿Regatear? Probá», dice {npc}.'],
  acepta: ['«Está bien», dice {npc}.'],
  rechaza: ['«No», dice {npc}.'],
  contraoferta: ['«Puedo bajar algo», dice {npc}.'],
  cifra: ['Te pide {monto}.', 'La cifra queda en {monto}.', '{npc} marca {monto} con los dedos.'],
  trueque: ['Le das {objeto} y te llevás {producto}.'],
  regateo_sale: ['Lo dejás ahí. {npc} vuelve a lo suyo.', 'Te vas sin cerrar trato.'],
  regateo_opciones: ['Podés pedir rebaja, ofrecer un monto, ofrecer algo a cambio, pagar de más, aceptar o irte.', '{npc} espera. ¿Ofrecés algo, aceptás o te vas?', '«¿Y? ¿Cerramos o no?», dice {npc}.', '{npc} tamborilea los dedos. Falta que digas una cifra, que aceptes o que te vayas.', '{npc} espera tu jugada. ¿Pedís rebaja, ofrecés algo o te vas?'],
  regateo_pago_mas: ['Le das {monto}, más de lo que pidió. {npc} te mira distinto.'],
  regateo_trueque_no: ['No tenés eso para cambiar.', 'Buscás algo para ofrecer en el cambio, pero no lo tenés.', 'Eso no está entre tus cosas, no hay trueque posible.', 'Tanteás la bolsa. No tenés nada así para dar.', 'No llevás eso encima, así que no hay cambio.'],
  trabajo_nada: ['«Hoy no tengo nada para vos», dice {npc}.', '{npc} niega con la cabeza. «Hoy no hay trabajo.»', '«Hoy el día viene flojo, no hay qué hacer», dice {npc}.', '{npc} se encoge de hombros. «Nada por ahora.»', '«Volvé otro día, hoy no hay trabajo», dice {npc}.'],
  trabajo_hecho: ['«Ya trabajaste hoy. Volvé mañana», dice {npc}.', '{npc} te frena con una mano. «Por hoy ya hiciste bastante.»', '«Hoy ya cumpliste. Mañana vemos», dice {npc}.', '«Por hoy ya estás pago. Mañana hay más», dice {npc}.', '{npc} mueve la cabeza. «Hoy ya trabajaste; el resto es descanso.»'],
  trabajo_grave: ['{npc} te mira de arriba abajo. «Así no podés trabajar. Curate primero.»', '«Estás hecho un desastre. Primero curate», dice {npc}.', '{npc} frunce el ceño. «Con ese estado no te dejo cargar nada.»', '«No en ese estado. Andá a que te vean», dice {npc}.', '{npc} mira cómo te movés y niega. «Volvé cuando te repongas.»'],
  trabajo_acepta: ['«Bien. Empezamos», dice {npc}.'],
  trabajo_rechaza: ['«Como quieras», dice {npc}.'],
  trabajo_sigue: ['Seguís con el trabajo.', 'Volvés a lo tuyo.'],
  trabajo_abandona: ['Dejás el trabajo a medias. {npc} no dice nada, pero lo anota.'],
  trabajo_pregunta: ['¿Aceptás?', '¿Te sumás?'],
  trabajo_rumor: ['Mientras trabajás, alguien comenta algo que te queda dando vueltas.', 'Entre carga y carga, escuchás un comentario que no era para vos.'],
  trabajo_contratiempo: ['Algo sale mal y se pierde parte del día. La paga va a ser menor.'],
  trabajo_paga: ['Te pagan {monto}.'],
  favor_cumple: ['Hacés lo que te pide.'],
  favor_nadie: ['Acá nadie te debe nada.', 'No hay ningún favor pendiente en este lugar.', 'Mirás alrededor: nadie acá te debe una mano.', 'Nadie acá tiene una deuda con vos.', 'Por acá no hay nada que cobrar.'],
  fiado: ['{npc} duda, pero te da {producto}. «Me lo debés.»'],
  fiado_no: ['«Acá no se fía», dice {npc}.', '{npc} niega con la cabeza. «Primero se paga.»', '«Fiado no doy, ni a mi hermano», dice {npc}.', '{npc} levanta una mano. «Sin monedas no hay trato.»', '«Antes de llevarte algo, se paga», dice {npc}.'],
  info_vale: ['{npc} escucha con atención. «Eso vale algo.»'],
  info_sabia: ['{npc} se encoge de hombros. «Ya lo sabía.»', '«Eso ya me llegó hace rato», dice {npc}.', '{npc} sonríe sin ganas. «Traé algo nuevo.»', '«Noticia vieja», dice {npc}. «Eso ya lo conozco.»', '«Eso lo sabe medio pueblo», dice {npc}.'],
  info_nada: ['No tenés nada que contarle que no sepa.', 'Repasás lo que sabés, pero nada le serviría.', 'No se te ocurre nada que le interese escuchar.', 'Lo que sabés ya lo sabe cualquiera por acá.', 'No tenés ninguna novedad para ofrecerle.'],
});
const NUM = /\{(\w+)\}/g;
export const completar = (t, v) => t.replace(NUM, (m, k) => (v[k] !== undefined ? String(v[k]) : m));
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Línea t41 por ruta («pagos.sin_dinero», «regateo.serel_panadero.acepta») o provisional por clave. */
export function lineasDe(amp, clave) {
  const eco = amp?.economia;
  if (eco) {
    const partes = clave.split('.');
    let x = eco;
    for (const p of partes) x = x?.[p];
    if (Array.isArray(x) && x.length) return x;
    if (partes.length === 1 && Array.isArray(eco.pagos?.[clave]) && clave === 'sin_dinero') return eco.pagos[clave];
  }
  const ultima = clave.split('.').at(-1);
  return TEXTOS_ECONOMIA[clave] ?? TEXTOS_ECONOMIA[ultima] ?? [];
}
export function elegirLinea(amp, clave, valores = {}, sal = 0) {
  const l = lineasDe(amp, clave).map((t) => mayus(completar(t, valores)));
  if (!l.length) return '';
  const libres = sinRepetir(l);
  return libres[Math.abs(sal | 0) % libres.length];
}

/** Elige de una lista ya dada (sin repetir en la ventana). */
export function elegirDe(lista, valores = {}, sal = 0) {
  const l = lista.map((t) => mayus(completar(t, valores)));
  if (!l.length) return '';
  const libres = sinRepetir(l);
  return libres[Math.abs(sal | 0) % libres.length];
}
