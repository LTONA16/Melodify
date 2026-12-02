# Instrucciones de prueba de la unidad — u2-contracts

## Marco de pruebas y configuración

- **Runner**: Jest con el preset `jest-expo` ya configurado en `jest.config.js`. La unidad no introduce un runner nuevo: el `testMatch` existente ya incluye `packages/*/src/**/*.test.{ts,tsx}`, de modo que los archivos de prueba de `packages/contracts/src/` se descubren sin tocar la configuración.
- **Entorno**: Node, sin DOM. Las pruebas de esta unidad son puras: no montan componentes, no hacen red y no tocan base de datos.
- **Lenguaje**: TypeScript `strict`. Las pruebas se escriben en `.test.ts` junto al código, en `packages/contracts/src/`.
- **Resolución del paquete**: `jest.config.js` ya mapea `^@melodify/contracts$` a `packages/contracts/src`, así que las pruebas pueden importar desde el propio paquete o por ruta relativa.
- **Cobertura**: `jest.config.js` se actualiza en el Step 9 del plan para incluir `packages/contracts/src/**` en `collectCoverageFrom` y fijar el umbral de líneas del 80 % para esa ruta.

## Cómo ejecutar las pruebas de esta unidad

Comandos unit-scoped (nombran la ruta exacta de la unidad; no ejecutan el resto del proyecto):

- Pruebas de la unidad, sin cobertura:
  `npx jest --testPathPattern "packages/contracts/src"`
- Pruebas de la unidad, con cobertura de la ruta de la unidad:
  `npx jest --testPathPattern "packages/contracts/src" --coverage`
- Comprobación de tipos de la unidad:
  `npx tsc -b packages/contracts`
- Comprobación de tipos del workspace (compatibilidad de consumidores, Step 7–8):
  `npm run typecheck`

Archivos de prueba que ejecuta el comando de la unidad:

- `packages/contracts/src/views.test.ts`
- `packages/contracts/src/schemas.test.ts`

El comando de pruebas está disponible antes del primer ciclo de pruebas: el runner y el `testMatch` ya existen (brownfield). No se usa `npm test` ni `npm run test` sin filtro, porque rerunearía toda la suite en cada unidad.

## Objetivos de cobertura

- **Umbral de la unidad**: 80 % de líneas sobre `packages/contracts/src/**`, medido por la entrada de `coverageThreshold` que añade el Step 9 y verificable con `npx jest --testPathPattern "packages/contracts/src" --coverage`.
- **Umbral de equipo**: el 80 % de líneas sobre `app/src/**` y el 80 % de líneas, sentencias y funciones con 70 % de ramas sobre `apps/api/src/**` siguen vigentes; los mide **Build and Test** sobre la suite completa del proyecto ensamblado. El run unit-scoped no los juzga.
- Si un comando unit-scoped sale distinto de cero **solo** por el umbral global de cobertura (con todas las pruebas seleccionadas pasando), se registra como tal en `code-summary.md`: no es una prueba fallida. Por eso los comandos con cobertura van en su propia invocación, sin pasos posteriores que el código de salida pudiera detener.

## Guía de dobles y datos de prueba

- **Sin dobles de red ni de base de datos**: esta unidad no llama a servicios externos. Las pruebas de esquemas pasan objetos en memoria a `safeParse`/`parse` y afirman `success` y la forma del resultado; las pruebas de tipos construyen fixtures tipados y dejan que `tsc -b` sea la aserción.
- **Datos de prueba**: fixtures en línea dentro de cada archivo de prueba (factories pequeñas por forma, p. ej. `makeUserView(overrides)`). Nada de archivos de fixture compartidos ni de estado mutable entre pruebas.
- **Reloj y fechas**: se usan cadenas ISO fijas con zona (`2026-01-01T00:00:00.000Z`); no se depende de la hora actual.
- **Aislamiento**: cada prueba es independiente; no se comparte estado entre casos. Las pruebas de límites usan valores justo por debajo, en el límite y justo por encima.
- **Pruebas que no valen**: prohibidas las aserciones que siempre pasan y las que solo comprueban que el módulo importa. Cada caso afirma una regla de negocio (BR/NFR) con un resultado observable.

## Pruebas escritas pero no ejecutadas en esta unidad

- La suite de contrato del API (`apps/api/test/contracts.test.ts`) se actualiza en el Step 7 por compatibilidad, pero su ejecución requiere PostgreSQL de prueba (`TEST_DATABASE_URL`) y la corre **Build and Test** sobre el proyecto ensamblado. Si en el entorno de la unidad no hay base disponible, se registra el motivo en `code-summary.md` y no se marca como ejecutada.
