// Almacén seguro (H1, R10): ÚNICO archivo que nombra localStorage/sessionStorage (la regla de ESLint lo prohíbe en el resto).
// Con cookies o datos del sitio bloqueados, el solo nombrar `localStorage` lanza SecurityError; por eso todo acceso,
// incluido `raiz[nombre]`, va dentro del try. Lectura → null; escritura y borrado → false si algo falla.
// La página (index.html) mantiene su propio bloque <almacen>: es un script clásico y no puede importar.

/** @param {'localStorage'|'sessionStorage'} nombre @param {object} [raiz] objeto global (inyectable en pruebas) */
export function almacenSeguro(nombre, raiz = globalThis) {
  const con = (fn, malo) => { try { const a = raiz[nombre]; return a == null ? malo : fn(a); } catch { return malo; } };
  return {
    getItem: (k) => con((a) => a.getItem(k) ?? null, null),
    setItem: (k, v) => con((a) => { a.setItem(k, v); return true; }, false),
    removeItem: (k) => con((a) => { a.removeItem(k); return true; }, false),
  };
}
