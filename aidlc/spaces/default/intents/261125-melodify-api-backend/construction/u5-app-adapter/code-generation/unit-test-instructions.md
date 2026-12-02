# Instrucciones de pruebas unitarias e integración — `u5-app-adapter`

## Configuración del ejecutor (`Jest + jest-expo`)

- **Framework**: Jest `29.7.0` con preset `jest-expo` `58.0.15` y `@testing-library/react-native` `13.3.3` definido en `jest.config.js` (`rootDir: "."`, `TZ="Europe/Madrid"`).
- **Aislamiento**: ninguna prueba de `u5-app-adapter` realiza peticiones HTTP reales ni usa credenciales de Spotify en vivo; `globalThis.fetch` y los puertos de `expo-secure-store` / conectividad se simulan explícitamente en cada prueba o doble inyectado.

## Comandos acotados de `u5-app-adapter`

Ejecutar desde la raíz del repositorio (acotados a los archivos de prueba propios de `u5-app-adapter`, sin lanzar suites de `apps/api`):

1. **Verificación previa del runner (Step 2):**
   ```bash
   npx jest app/src/bootstrap/__tests__/logger.test.ts packages/app-session --coverage=false
   ```

2. **Capa de transporte, validadores, mapeo, borradores y disponibilidad (Step 4):**
   ```bash
   npx jest app/src/data/__tests__/http-client.test.ts app/src/data/__tests__/validators.test.ts app/src/data/__tests__/view-mapper.test.ts app/src/data/__tests__/draft-store.test.ts app/src/data/__tests__/service-availability.test.ts --coverage=false
   ```

3. **Capa de sesión y cliente autenticado (Step 6):**
   ```bash
   npx jest packages/app-session app/src/data/__tests__/api-client.test.ts app/src/data/__tests__/session-controller.test.ts --coverage=false
   ```

4. **Capa de contenido y actividad (Step 8):**
   ```bash
   npx jest app/src/data/__tests__/content-gateway.test.ts app/src/data/__tests__/activity-gateway.test.ts app/src/comments/__tests__/comments-controller.test.ts --coverage=false
   ```

5. **Suite completa acotada de la unidad `u5-app-adapter` (Step 10):**
   ```bash
   npx jest packages/app-session app/src/data app/src/comments app/src/state app/src/components app/src/screens app/src/bootstrap --coverage=false
   ```

## Objetivos de cobertura y comprobaciones estáticas

- **Suelo de cobertura del proyecto (`jest.config.js`)**: **80 % de líneas** en `./app/src/**`, `./packages/app-session/src/**` y cada paquete móvil por separado (verificado en el cierre del paquete con `npm test` / `jest --coverage`).
- **Chequeos estáticos obligatorios**:
  - `npm run typecheck` (`tsc -b`)
  - `npm run lint` (`eslint .`)
  - Verificación de cero llamadas a `console.*` fuera de `app/src/bootstrap/logger.ts`.

## Dobles de prueba y gestión de estado

- **`fetch` y relojes**: inyectar o sustituir `globalThis.fetch` y temporizadores falsos de Jest (`jest.useFakeTimers()`) al probar el timeout de `10_000 ms` en `HttpClient` y la coalescencia de `refreshOnce()`.
- **Almacenamiento seguro**: pasar adaptadores `SecureStorePort` en memoria a `createAppSession` sin importar `expo-secure-store` en código de producción fuera de `packages/app-session/src/secure-store-adapter.ts`.
- **Respaldo local**: crear instancias frescas de `createContentStore()` por caso cuando se pruebe el modo `offline`, verificando explícitamente que el respaldo jamás sea mutado por errores o bloqueos de escritura.
