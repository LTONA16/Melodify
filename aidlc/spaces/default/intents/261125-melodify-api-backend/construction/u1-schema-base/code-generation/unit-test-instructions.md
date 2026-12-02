# Instrucciones de prueba — u1-schema-base

## Framework y configuración

- Framework: Vitest 5.1.2 con `@vitest/coverage-v8`, configurado en `apps/api/vitest.config.mts`.
- Entorno: Node, archivos `test/**/*.test.ts`, ejecución en serie porque todas las pruebas comparten la misma base de pruebas.
- `globalSetup` aplica las migraciones reales con `prisma migrate deploy` contra `TEST_DATABASE_URL`; por defecto, `postgresql://melodify:melodify@localhost:55432/melodify_test?schema=public`.
- Prerrequisito documentado: PostgreSQL local levantado desde `apps/api` con `docker compose up -d`. No se usan servicios externos, credenciales de Spotify ni dobles de red.

## Comando exacto de esta unidad

Ejecutar desde la raíz del repositorio:

```bash
npm --workspace @melodify/api exec vitest run test/schema-u1.test.ts test/db.test.ts
```

Este comando está delimitado a los archivos de esta unidad y a las pruebas de base existentes que siguen siendo válidas. No usar `npm test` ni `npm --workspace @melodify/api test`: ejecutaría toda la suite y los umbrales globales en cada unidad.

## Cadencia

La metodología es `test-after`: primero se implementa la capa de datos (`schema.prisma` y la migración), después se escriben y ejecutan las pruebas de esa capa. No hay capas de repositorio, lógica, API ni frontend en U1, porque es una unidad `spec`.

## Cobertura esperada

- Las puertas del equipo son 80 % de líneas en `app/src/**` y 80 % de líneas, sentencias y funciones con 70 % de ramas en `apps/api/src/**`, sin `server.ts`.
- Build and Test comprueba esos umbrales sobre la suite completa del proyecto ensamblado; la ejecución unitaria de arriba no los juzga.
- No se baja, desactiva ni reescribe ningún umbral para que pase esta unidad.

## Dobles y datos de prueba

- No hay mocks de PostgreSQL: las restricciones se comprueban en la base real.
- Cada prueba usa IDs con prefijo propio y limpia sus filas en `beforeEach`/`afterEach`.
- Las inserciones que deben fallar se ejecutan dentro de una transacción que se revierte, para que la base quede limpia aunque la restricción funcione.
- No se guardan secretos en datos de prueba; los hashes son cadenas opacas y no representan credenciales reales.

## Pruebas requeridas

1. `schema-u1.test.ts`: las ocho tablas del modelo y `consent_records` existen en `information_schema`.
2. `schema-u1.test.ts`: las columnas temporales de cuenta, sesión, consentimiento, obra, opinión, me gusta, comentario y seguimiento son `timestamp with time zone`.
3. `schema-u1.test.ts`: dos cuentas con el mismo handle normalizado en distinta capitalización son rechazadas por la unicidad de base.
4. `schema-u1.test.ts`: `consent_records` admite un registro por cuenta, referencia `users.id` y desaparece al borrar la cuenta.
5. `schema-u1.test.ts`: `works.type` solo acepta `cancion`, `album` y `artista`.
6. `schema-u1.test.ts`: `opinions.rating` acepta 5 y 50, y rechaza 4 y 51.
7. `schema-u1.test.ts`: `opinions.text` acepta 2000 caracteres visibles y rechaza 2001.
8. `schema-u1.test.ts`: no existen dos opiniones del mismo autor sobre la misma obra.
9. `schema-u1.test.ts`: no existen dos me gusta del mismo usuario sobre la misma opinión.
10. `schema-u1.test.ts`: `comments.text` acepta 1000 caracteres visibles y rechaza 1001.
11. `schema-u1.test.ts`: con `idempotencyKey`, no existen dos comentarios del mismo autor sobre la misma opinión con la misma clave; sin clave, sí pueden coexistir dos comentarios distintos.
12. `schema-u1.test.ts`: un seguimiento a la propia cuenta y un par de seguimiento duplicado son rechazados.

## Reversión

La reversión se verifica fuera de la suite unitaria, aplicando `down.sql` en una base de comprobación desechable y volviendo a aplicar las migraciones. Si no se ejecuta por falta de contenedor, se registra como no ejecutada en `code-summary.md` con el motivo; nunca se afirma que se verificó sin haberlo hecho.
