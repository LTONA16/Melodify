# Requisitos de seguridad detallados — u2-contracts

> Proveniencia: `functional-spec.md` y `rules.md` de `functional-design/`; `requirements.md` (FR1–FR9 y NFR1–NFR10); `contract-summary.md` (C2 y C4); `technology-stack.md`; y las reglas activas del espacio. U2 es `library`: fija la forma canónica de las peticiones, respuestas, errores y vistas que consumen U3, U4 y U5; no expone rutas, no ejecuta reglas de negocio y no toca base de datos.

Los requisitos detallados heredan el ID del requisito de análisis y añaden un subnúmero. Los objetivos no numéricos de `requirements.md` se mantienen como reglas verificables sobre la forma del contrato; no se inventan SLO artificiales.

## NFR1 — Seguridad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR1.1 | Ninguna forma del paquete transporta contraseña, hash, refresh plano fuera de la respuesta que lo emite, token de Spotify, client secret ni correo. | NFR1, BR1.3, BR1.4, BR7.2 | `UserView`, `OpinionView`, `CommentView`, `ActivityView` y `HealthResponse` no declaran esos campos; el esquema los rechaza si se intentan añadir. |
| NFR1.2 | Los esquemas Zod son la única fuente de validación de forma y declaran longitudes y formatos que el servidor vuelve a comprobar. | NFR1, FR1.5, FR3.5, BR2.2 | `RegisterInput`, `LoginInput`, `OpinionInput` y `CommentInput` exponen `min`/`max` y patrón; el servicio rechaza antes de dominio. |
| NFR1.3 | El paquete no importa React, cliente HTTP ni acceso a red; la raíz publica solo tipos y `./schemas` publica los esquemas. | NFR1, NFR8, NFR9, BR2.3 | El bundle móvil no arrastra runtime de validación ni dependencias de interfaz por usar los tipos. |
| NFR1.4 | El contrato no incluye credenciales de Spotify; el ID externo de obra es opaco y público. | NFR1, restricciones del proyecto | Ninguna forma referencia tokens, client secret ni credenciales; `WorkView.externalId` es solo texto. |

## NFR2 — Sesión

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR2.1 | `SessionView` expone `accessToken`, `refreshToken`, `expiresIn` y `user`, y nunca hash de refresh, familia ni fechas internas de revocación. | NFR2, FR1.2, FR1.3, BR1.4 | La forma coincide con C4; no hay campo de hash ni de familia. |
| NFR2.2 | El valor plano del refresh solo aparece en la respuesta que lo emite; renovación y cierre no lo reexponen como dato de la vista interna. | NFR2, FR1.3, FR1.4, BR1.4 | La vista de sesión no contiene estado interno de rotación. |

## NFR5 — Datos y tiempo

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR5.1 | Los IDs externos de obra viajan como cadenas opacas que conservan caso, longitud y ceros a la izquierda. | NFR5, FR3.1, BR4.1 | `WorkView.externalId` es `string` sin normalización; `OpinionInput.work.externalId` tampoco se transforma. |
| NFR5.2 | El `handle` se compara de forma case-insensitive y la respuesta siempre usa la forma normalizada en minúsculas. | NFR5, FR2.2, BR1.1 | `UserView.handle` y `AuthorView` solo muestran la forma normalizada. |
| NFR5.3 | Todas las marcas de tiempo del contrato son cadenas ISO 8601 con zona horaria. | NFR5, BR6.1 | `UserView`, `SessionView`, `OpinionView`, `CommentView`, `LikeView` y `ActivityView` declaran `string` de fecha con zona. |
| NFR5.4 | Los empates se ordenan por ID estable y `nextCursor` es opaco; el contrato no expone el contenido del cursor. | NFR5, FR4.3, BR3.2 | El cliente solo reenvía `nextCursor`; `null` significa fin de la colección. |

## NFR6 — Rendimiento y escalabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR6.1 | Toda lista usa el mismo par de paginación: `limit` de 1 a 50 con valor por defecto 20 y `nextCursor`; no hay respuestas ilimitadas. | NFR6, FR4.3, BR3.1 | `PaginationQuery` y `CursorPage` fijan los límites; coincide con el parámetro `Limit` de C4. |

## NFR7 — Observabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR7.1 | `HealthResponse` distingue explícitamente servicio disponible o degradado y base arriba o abajo, sin datos de cuentas ni secretos. | NFR7, FR9.1, BR7.1 | La forma expone `status` (`ok`/`degraded`), `version` y `database` (`up`/`down`); coincide con la ruta `/health` de C4. |

## NFR8 — Calidad y pruebas

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR8.1 | TypeScript estricto, ESLint con `eslint-config-expo` y Prettier se aplican al paquete. | NFR8, reglas del equipo | `npm run typecheck` y `npm run lint` pasan en CI. |
| NFR8.2 | Zod 4.6.7 es la única fuente de validación y documentación HTTP; el paquete se prueba con Vitest y cadencia `test-after`. | NFR8, C2, reglas del equipo | Las pruebas del paquete se ejecutan dentro de `npm test` sin servicios externos. |
| NFR8.3 | La cobertura del paquete forma parte de la puerta del equipo; no se inventa un umbral distinto ni se baja el afirmado. | NFR8, puerta del equipo | Los umbrales afirmados para `app/src/**` y `apps/api/src/**` no se rebajan; el paquete añade pruebas de esquema verificables. |

## NFR9 — Despliegue y compatibilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR9.1 | El contrato es aditivo bajo `/api/v1`; un cambio incompatible obliga a `/api/v2` y los consumidores ignoran campos desconocidos. | NFR9, BR6.2 | Los campos nuevos son opcionales; un cambio incompatible no se publica bajo `/api/v1`. |
| NFR9.2 | Los alias de compatibilidad (`userId`, `workId`, `workTitle`, `workArtist`, `details[]`) son opcionales y transitorios; el código nuevo usa `id`, `work` y `field`. | NFR9, BR6.3 | La forma canónica convive con alias opcionales sin generar dos verdades contradictorias. |
| NFR9.3 | El paquete se consume desde Expo Go sin módulos nativos; no hay entornos remotos. | NFR9, reglas del equipo | Usar los tipos no exige compilación propia ni staging, nube o túnel. |

## NFR10 — Cumplimiento

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR10.1 | `RegisterInput` exige `consentAccepted` verdadero; el contrato no permite crear cuenta sin consentimiento. | NFR10, FR8.1, BR1.2 | El esquema rechaza `consentAccepted` distinto de `true`. |
| NFR10.2 | Ninguna forma transporta datos personales innecesarios; se aplica minimización (sin correo). | NFR10, BR7.2 | `UserView` no declara correo ni datos internos de sesión. |

## Amenazas consideradas

- **Fuga de secretos en el contrato**: mitigada por NFR1.1 y BR7.2; ninguna vista declara contraseña, hash, token de Spotify ni correo.
- **Validación divergente entre app y servicio**: mitigada por NFR1.2 y BR2.2; los esquemas compartidos son la única fuente de forma.
- **Arrastre de runtime al bundle móvil**: mitigada por NFR1.3 y BR2.3; la raíz solo publica tipos y `./schemas` los esquemas.
- **Ruptura silenciosa de consumidores ya desplegados**: mitigada por NFR9.1, NFR9.2 y BR6.2/BR6.3; la evolución es solo aditiva.
- **Exposición de estado interno de sesión**: mitigada por NFR2.1 y BR1.4; la vista de sesión no incluye hash, familia ni revocaciones.

## Aplicabilidad a U2

U2 no ejecuta autenticación, rutas, paginación ni acceso a datos. Sus requisitos detallados describen la forma canónica que U3, U4 y U5 consumen y validan. Los NFR centrados en runtime del servicio se trazan como `N/A` en `traceability.json` con su razón: NFR3 (fiabilidad) y NFR4 (concurrencia y consistencia) los implementan las unidades de servicio y el esquema de U1, no el paquete de contratos.
