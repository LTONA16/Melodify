/**
 * El `handle` como clave de búsqueda.
 *
 * Se guarda en minúsculas y el servicio lo normaliza antes de escribir o
 * buscar: así `Demo` y `demo` son la misma cuenta sin depender de `citext` ni
 * de una extensión de Postgres. Vive en su propio módulo porque lo usan las
 * cuentas y los perfiles, y dos copias de la regla acabarían divergiendo.
 */
export function normalizeHandle(handle: string): string {
  return handle.trim().toLowerCase();
}
