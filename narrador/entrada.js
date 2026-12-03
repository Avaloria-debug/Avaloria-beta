// Limpieza única de lo que escribe el jugador (H6). Al copiar y pegar desde otras apps llegan caracteres invisibles entre las letras,
// espacios duros y letras de ancho completo que la comprensión no reconoce. Se llama una sola vez, en `narrar`, justo después del corte de G6.
// NO se usa NFKC (cambiaría `º`, `…`, etc.) y no se tocan homoglifos (la «o» griega) ni letras duplicadas: no son pegado accidental.
// Se quitan: guion blando, marcas de dirección y de ancho cero, separadores de línea/párrafo, controles de dirección, joiners y la zona U+2060–U+206F, BOM.
const INVISIBLES = /[\u00AD\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const ESPACIOS_RAROS = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;
const ANCHO_COMPLETO = /[\uFF01-\uFF5E]/g;

/** @param {unknown} texto @returns {unknown} el mismo valor si no es texto */
export function limpiarEntrada(texto) {
  if (typeof texto !== 'string') return texto;
  return texto
    .replace(INVISIBLES, '')
    .replace(ESPACIOS_RAROS, ' ')
    .replace(ANCHO_COMPLETO, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
}
