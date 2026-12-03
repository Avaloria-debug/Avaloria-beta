// Reglas de ESLint de H1 (R10): nombrar localStorage/sessionStorage fuera de narrador/almacen.js está prohibido.
// Las usan eslint.config.mjs (código de narrador/, js/, core/, sw.js) y tools/regla-almacen.mjs (script de index.html).
export const NOMBRES = ['localStorage', 'sessionStorage'];
export const MENSAJE = 'Usar el almacén seguro (narrador/almacen.js): nombrar localStorage/sessionStorage puede lanzar SecurityError.';
export const REGLAS = {
  'no-restricted-globals': ['error', ...NOMBRES.map((name) => ({ name, message: MENSAJE }))],
  'no-restricted-properties': ['error', ...['window', 'globalThis', 'self'].flatMap((object) => NOMBRES.map((property) => ({ object, property, message: MENSAJE })))],
};
