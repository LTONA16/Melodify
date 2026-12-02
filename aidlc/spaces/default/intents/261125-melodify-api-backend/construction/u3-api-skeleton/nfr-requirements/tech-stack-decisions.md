# Decisiones de stack tecnológico — u3-api-skeleton

> Proveniencia: `requirements.md` (NFR6, NFR8, NFR9), `contract-summary.md` (C1, C3 y C4), `functional-spec.md` y `rules.md` de `functional-design/`, y `technology-stack.md`. U3 no introduce dependencias nuevas: confirma el stack ya implementado en `apps/api` y fija lo que las rutas nuevas deben respetar.

## Decisiones confirmadas

| ID | Decisión | Justificación | Alternativa rechazada |
|---|---|---|---|
| NFR8.1 | Fastify 5 con `fastify-type-provider-zod`: el esquema de cada ruta es a la vez la validación de entrada, la serialización de salida y la documentación OpenAPI. No se añade un segundo validador ni se valida a mano en los manejadores. | Es la configuración ya presente en `app.ts` y la que fija `technology-stack.md`; una sola fuente de forma evita que la ruta y el contrato se separen. | Validar con `JSON Schema` aparte o con comprobaciones manuales; duplicaría la verdad y la haría divergir del paquete. |
| NFR8.2 | Prisma 6.19.3 sobre PostgreSQL 16 (`postgres:16-alpine` en Docker local), usando solo los modelos que creó U1. U3 no añade migración ni cambia el esquema. | C1 declara el esquema propiedad de U1 y `functional-spec.md` §Fronteras lo confirma; las consultas del feed y de las opiniones ya tienen sus índices. | Añadir índices o columnas desde U3; exigiría migración y su reversión para un beneficio que el volumen local no mide. |
| NFR8.3 | `@node-rs/argon2` 2.2.2 para contraseñas y `@fastify/jwt` 10.2.9 para el token de acceso; SHA-256 de `node:crypto` para el refresh. Sin `bcrypt`, sin `jsonwebtoken` y sin una segunda librería de criptografía. | Es el stack ya implementado en `lib/passwords.ts`, `lib/tokens.ts` y `plugins/auth.ts`; Argon2id es lo que exige NFR1 y SHA-256 basta para un valor aleatorio de 256 bits. | Usar Argon2 también para el refresh; encarecería cada rotación sin aportar resistencia, porque el token no es adivinable. |
| NFR8.4 | Vitest 5.1.2 con cobertura v8, cadencia `test-after` y `TEST_DATABASE_URL` contra PostgreSQL local de prueba. Los umbrales afirmados (80 % de líneas, sentencias y funciones y 70 % de ramas en `apps/api/src/**`, sin `server.ts`) no se rebajan. | Es la puerta de CI del equipo y la configuración que ya cubre el servicio; la app mantiene Jest y `jest-expo`, que U3 no toca. | Bajar el umbral o excluir las rutas nuevas de la cobertura; convertiría la puerta en un adorno. |
| NFR9.1 | Un solo proceso Fastify sirve toda la superficie `/api/v1`: U3 es dueño de las rutas de cuentas, opiniones, feed y salud dentro de ese proceso, no de un servicio aparte. | C4 reparte la API por ruta y no por despliegue, y Q4-A ya decidió un único servicio; U4 añadirá sus rutas al mismo proceso. | Separar las opiniones en un segundo servicio; obligaría a red interna, contratos nuevos y un despliegue que el alcance prohíbe. |
| NFR9.2 | Swagger UI se sirve solo fuera de producción: la documentación se registra cuando `NODE_ENV` no es `production`, y en producción la ruta no existe. | Es comportamiento estable del servicio y regla del equipo; `app.ts` ya lo implementa con ese valor por defecto. | Servirla siempre o desactivarla también en desarrollo; lo primero expone la superficie y lo segundo quita la única documentación viva. |
| NFR9.3 | Sin entornos remotos: PostgreSQL en Docker en el portátil, la API escuchando en la red local y la app en Expo Go sobre el teléfono. Sin staging, sin nube, sin túneles, sin EAS y sin paso de despliegue en CI. | Es la regla permanente del equipo y la forma en que se demuestra el esqueleto: dos dispositivos en la misma red. | Un entorno remoto de pruebas; contradice la regla permanente y no aporta al recorrido que se quiere demostrar. |
| NFR9.4 | La evolución de la superficie es solo aditiva bajo `/api/v1`: campos nuevos opcionales, consumidores que ignoran lo desconocido y `/api/v2` para cualquier cambio incompatible. | C4 y la decisión Q1-A; la app y el servicio se despliegan por separado aunque compartan el paquete de contratos. | Cambiar la forma de un campo ya publicado; rompería a la app que aún no se ha actualizado. |

## Configuración, no dependencias

- **`LOG_LEVEL`** se añade a `config/env.ts` y a `apps/api/.env.example` como variable validada al arrancar. Es configuración del proceso: no trae paquete nuevo y el nivel por defecto sigue derivándose de `NODE_ENV` cuando no se declara (NFR7.1).
- **`trustProxy: false`** se mantiene tal cual: no hay proxy delante del servicio en la red local, y confiar en cabeceras de reenvío sin proxy permitiría falsear la IP del límite de peticiones.
- **`bodyLimit: 64 KiB`** se mantiene: ninguna petición legítima de este alcance se acerca, y acota el coste de un cuerpo malicioso.

## Sin cambios de dependencias

Esta pasada no instala paquetes, no modifica `package.json`, no añade repositorio al intento y no introduce secretos. El trabajo se limita a documentar las decisiones que U3 hereda y que Code Generation ejecutará sobre el stack ya presente.
