# Especificación de infraestructura — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/performance-design.md`: transporte HTTP (`10_000 ms`), `EXPO_PUBLIC_API_URL`, `ServiceAvailability` y respaldo local.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/security-design.md`: almacenamiento cifrado en `expo-secure-store`, separación de Spotify y frontera del bundle móvil.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/logical-components.md`: componentes `HttpClient`, `AppSession`, `ApiClient`, `ContentGateway`, `DraftStore` y `ContentStore`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`: `MobileClientComponent` embebido en Expo Go.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: operación contra `/api/v1` y degradación en `offline`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: contrato REST `/api/v1` en red local.

## Topología de despliegue local (`NFR9.1`, `NFR1.2`)

Este proyecto descarta por regla permanente del equipo entornos remotos, staging, nube, túneles o compilación nativa EAS Build/stores. Toda ejecución real de `u5-app-adapter` ocurre en dispositivos móviles con **Expo Go (SDK 58)** conectados por la misma red Wi-Fi local al portátil donde corren Fastify (`apps/api`) y PostgreSQL 16 en Docker.

| Componente / Entorno | Ejecución / Ubicación | Configuración y red | Justificación |
|---|---|---|---|
| **Cliente móvil (`u5-app-adapter`)** | Expo Go SDK 58 (iOS/Android en dispositivo físico o emulador local) | Lee `process.env.EXPO_PUBLIC_API_URL` (ejemplo: `http://192.168.x.x:3000`); anexa `/api/v1` si falta | Sin módulos nativos propios ni prebuild; mantiene PKCE de Spotify intacto en el teléfono (`NFR1.2`, `NFR9.1`). |
| **Servicio destino (`/api/v1`)** | Portátil local (`apps/api`, puerto `3000`) | Escucha en `0.0.0.0:3000` en red local; responde a `/api/v1/*` y `/api/v1/health` | Un único servicio local comparte red con ambos dispositivos para la prueba de extremo a extremo. |
| **Base de datos** | Contenedor Docker local (`postgres:16-alpine`, puerto `55432`) | Consumida exclusivamente por `apps/api`; la app jamás abre conexiones directas a PostgreSQL | Mantiene el aislamiento cliente-servidor y cumplimiento LFPDPPP local (`NFR10.1`). |

## Recursos compartidos en el dispositivo

| Recurso del dispositivo | Uso exacto en `u5-app-adapter` | Aislamiento / Frontera |
|---|---|---|
| **`expo-secure-store`** (`~58.0.3`) | Persiste `SessionRecord` (`userId`, `handle`, `displayName`, `accessToken`, `refreshToken`) bajo clave exclusiva de Melodify (`NFR1.1`). | Separado de las claves PKCE de `@melodify/spotify/auth`; nunca almacena secretos estáticos ni contraseñas (`NFR1.2`). |
| **`expo-network`** (`~58.0.5`) | Conservado por `@melodify/connectivity` existente para señales de conectividad del dispositivo. | La disponibilidad real de escritura la determina `HttpClient` + `GET /api/v1/health` (`NFR3.3`). |
| **Memoria RAM de proceso (`app/src/data/`)** | `ContentGateway` (estado suscrito por colección), `DraftStore` (borradores en curso) y `@melodify/content-store` (respaldo de solo lectura en `offline`, `NFR3.2`). | Se reinicia al salir de sesión o ejecutar `DELETE /users/me` (`NFR10.1`); los datos de respaldo llevan marca explícita y nunca se mezclan con datos reales. |

## Variables de entorno y documentación

| Archivo | Variable | Naturaleza | Política |
|---|---|---|---|
| `app/.env.example` | `EXPO_PUBLIC_API_URL=` | Pública (URL base HTTP del servicio local en LAN, sin rutas finales duplicadas) | Documentada como plantilla vacía; prohibido incluir tokens o credenciales (`NFR1.1`, `NFR9.1`). |
| `app/.env` (local, gitignored) | `EXPO_PUBLIC_API_URL` | Solo máquina desarrolladora (`http://<IP-LAN>:3000`) | Si falta o es inválida al arrancar en Expo Go, `HttpClient` degrada limpiamente a `unreachable` sin cierre abrupto (`NFR3.1`). |

## Assumptions & Open Questions

None. Toda la especificación respeta la ausencia permanente de nube/túneles/EAS definida en `team.md` §Deployment.
