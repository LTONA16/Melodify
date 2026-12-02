# Preguntas de Diseño Funcional — u3-api-skeleton

> U3 reúne `AccountComponent` (registro, acceso, renovación y cierre de sesión), `OpinionComponent` (publicar y leer una opinión y el feed global), la ruta de salud de `HttpApiComponent` y el consentimiento del registro. Las historias asignadas son US1.1, US1.2, US1.3, US3.1, US3.3, US5.1, US6.2 (solo consentimiento), US7.1 y US7.2 (solo salud y log), según `unit-of-work-story-map.md`.
>
> Las tres esquinas que parecían abiertas quedaron resueltas por los artefactos anteriores y por el código que ya existe en `apps/api`; ninguna necesita una decisión nueva de la persona. Quedan registradas abajo con su fuente, y la Q1 además como supuesto de diseño para que lo confirmes en el checkpoint de la unidad.

## Decisiones heredadas que se aplican sin reabrir

- **Q1 — alcance de la app dentro de U3.** `unit-of-work.md` nombra «las pantallas de la app que usan ese recorrido» al describir el tramo, pero `unit-of-work-story-map.md` asigna los criterios de aceptación del lado de la app a U5 `u5-app-adapter` (US3.3 → estados vacío y error; US7.1/US7.2 → mensajes y degradación) y `unit-of-work.md` declara U3 de tipo `service`. Resuelto: **U3 entrega solo el servidor**. Las pantallas ya existen en `app/src/screens/{login,crear,inicio,detalle-opinion,detalle-obra}` y hoy leen del contenido en memoria; conectarlas, renovar la sesión en silencio y servir el respaldo local es U5. U3 deja las rutas y los estados que U5 necesita.
- **Q2 — validación del `handle` en el acceso.** `packages/contracts` ya publica `loginBodySchema` validando el `handle` con el esquema del registro, y `apps/api/src/modules/auth/routes.ts` ya declara `422` en `/auth/login`. Resuelto: **formato estricto con campo responsable** (`422`, `field: "handle"`), que es lo que el paquete y la ruta ya hacen. Lo único que hay que corregir es el comentario de `loginBodySchema`, que dice lo contrario que su código.
- **Q3 — límite de intentos en el acceso.** `apps/api/src/app.ts` registra `@fastify/rate-limit` con `global: false` y `apps/api/src/modules/auth/routes.ts` ya aplica límites por ruta y por IP: 20 peticiones por minuto en registro y acceso, 60 en renovación y cierre. Resuelto: **se mantiene el límite por IP y ruta**; no se añade estado por cuenta, porque `requirements.md` no lo pide y NFR6 no fija objetivo numérico.
- **Forma publicada de una opinión.** La decide `packages/contracts` —`opinionId`, `author: AuthorView`, `work: WorkView` obligatorio, más `likedByMe` e `isOwn`—, no el OpenAPI de `contract-summary.md`, que declara `id` y `author: UserView`. El paquete ya está construido y revisado por U2; el OpenAPI de inception es anterior. La divergencia se anota como desviación en `functional-spec.md`.
- **Reglas de validación.** A1 (`handle` de 3 a 30, minúsculas, dígitos y guion bajo; contraseña de 8 a 128 no solo espacios) y A2 (reseña de 1 a 2000 caracteres no solo espacios) vienen de `requirements.md` y ya están en los esquemas compartidos.
- **Obra sin metadatos externos.** El servicio no consulta Spotify ni guarda tokens (A4, FR3.1): el título y el artista llegan en el cuerpo y se guardan como caché de presentación al publicar la primera opinión.
- **Paginación por cursor.** 20 elementos por defecto y 50 como máximo, orden de más reciente a más antiguo con el ID como desempate, cursor opaco (FR4.3, `contract-summary.md` C4).

## Supuestos de diseño registrados

- **S1 — el tramo se demuestra con el servicio real, no con dobles.** La verificación del esqueleto es el recorrido entre dos dispositivos de la misma red local con el servicio y PostgreSQL levantados en el portátil (`team.md` §Walking Skeleton); una prueba que sustituya el servicio por un doble no cuenta como verificación del tramo.
- **S2 — la caché de presentación no se reescribe.** Una segunda opinión sobre la misma obra reutiliza el título y el artista ya guardados, aunque el cliente envíe otros; la obra se identifica por `type` + `externalId`, y el `workId` que expone el contrato es la composición opaca de ambos.
- **S3 — el registro devuelve sesión completa.** Registrar abre sesión en la misma respuesta (`201` con `SessionView`), porque la app necesita entrar con una sola llamada y así lo declara `contract-summary.md` C4.
- **S4 — el cierre de sesión es idempotente.** Cerrar con un refresh ya revocado responde `204` y no revela si el token existía; la revocación de la familia la dispara la reutilización, no el cierre.

## Análisis de respuestas

No hay respuestas nuevas que analizar: no hay ambigüedad, contradicción ni detalle faltante que bloquee la generación de artefactos. Las esquinas que afectan a este tramo quedan resueltas como reglas en `rules.md` y como flujos en `functional-spec.md`: formato y unicidad del `handle`, consentimiento obligatorio, límites de valoración y reseña, ID externo opaco, caché de presentación, paginación acotada por cursor, sobre de error en español, revocación de la familia de refresh, salud con sonda de base y ausencia de secretos en respuestas y logs.
