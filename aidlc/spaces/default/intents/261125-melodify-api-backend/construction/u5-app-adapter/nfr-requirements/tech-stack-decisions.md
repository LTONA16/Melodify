# Decisiones de pila tecnológica — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: arquitectura de `app/src/data/` y evolución de `AppSession`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/frontend-components.md`: jerarquía de componentes, `AuthGate`, `ContentGateway`, `DraftStore` y sustitución en `app/src/bootstrap/`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: NFR1, NFR3, NFR8, NFR9.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: contrato `/api/v1` y tipos compartidos.
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md` y `app/package.json`: dependencias instaladas y restricciones Expo Go SDK 58.

## Selección tecnológica y justificación

| Área | Decisión adoptada | Alternativa descartada | Motivo y alineación NFR |
|---|---|---|---|
| **Cliente HTTP** | `globalThis.fetch` nativo de React Native `0.88.1` + `AbortController` (`10_000 ms`) dentro de `app/src/data/http-client.ts`. | `axios` o librerías HTTP de terceros | Cero dependencias nuevas (coherente con `packages/spotify/src/http.ts`), fácil stubbing en Jest sin red real (`NFR8.1`) y compatibilidad total con Expo Go SDK 58 (`NFR3.1`, `NFR9.1`). |
| **Contratos compartidos** | Importar **solo tipos TypeScript** (`import type ... from "@melodify/contracts"`) y replicar validaciones de interfaz puras (grafemas vía `Intl.Segmenter`, URL `http/https`, rango `0.5..5`) en `app/src/data/validators.ts`. | Importar esquemas Zod runtime desde `@melodify/contracts/schemas` o importar `apps/api/src/lib/text.ts` | Mantiene ligera la app Expo Go, respeta la frontera de paquetes ESLint y evita acoplar el cliente a código del servidor (`NFR1.3`, hallazgo mayor de revisión funcional). |
| **Gestión de sesión real** | Evolucionar `packages/app-session` en su sitio manteniendo `expo-secure-store ~58.0.3` y su patrón observable `subscribe()`, agregando estados `checking`/`expired`, tokens `accessToken`/`refreshToken`, `refreshOnce()` coalescido y separación de claves frente a `@melodify/spotify`. | Crear una segunda máquina paralela en `app/src/data/` o guardar tokens en AsyncStorage/ContentStore | Mantiene una única fuente de verdad entre `App.tsx`, `AuthGate` y `ApiClient`, y protege credenciales en almacenamiento cifrado del dispositivo (`NFR1.1`, `NFR1.2`, `NFR2.1`). |
| **Estado suscrito y respaldo** | Nuevo `ContentGateway` por dominio en `app/src/data/` con reductores propios + `subscribe()`, manteniendo `@melodify/content-store` intacto como respaldo de solo lectura en `offline`. | Añadir TanStack Query / Redux o mutar `ContentStore` directamente para simular escritura remota | Evita nuevas dependencias no aprobadas en `technology-stack.md`, garantiza propagación inmediata tras confirmación `2xx` (`NFR6.1`) y respeta aislamiento de solo lectura sin mezclar datos (`NFR3.2`). |
| **Navegación de perfiles y actividad** | Extender la cáscara de `AppShell` (`packages/app-shell` / `app/src/bootstrap/`) para soportar apertura de perfil ajeno (`GET /users/:handle`), editor de perfil (`PATCH /users/me`), diálogo de borrado (`ConfirmDeleteDialog`) y manejo tipado de toques sobre eventos `followed` en `Actividad`. | Dejar perfiles ajenos o eventos `followed` sin destino navegable | Cierra la brecha detectada en diseño funcional asegurando rutas navegables coherentes con los endpoints reales de `u4-api-social`. |
| **Pruebas y verificación** | Jest `29.7.0` + `jest-expo 58.0.15` + `@testing-library/react-native 13.3.3` sobre `test-after` por capa, simulando únicamente la frontera `fetch`/adaptador seguro. | Detectar contra red viva o bajar umbral de cobertura | Preserva pruebas deterministas en CI y exige `>= 80%` de líneas en `app/src/**` (`NFR8.1`). |

## Dependencias de runtime

- No se añaden paquetes npm nuevos en `app/package.json` ni módulos nativos fuera de Expo Go SDK 58 (`NFR9.1`).
- `@melodify/contracts` entra en `package.json` móvil únicamente como referencia de compilación TypeScript (`import type`), sin empaquetar código runtime de Zod en el bundle de Expo (`NFR1.3`).

## Assumptions & Open Questions

None. Todas las elecciones usan piezas existentes del monorepo verificadas en `technology-stack.md` y `app/package.json`.
