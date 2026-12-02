# Diseño de seguridad — u2-contracts

> Proveniencia: `security-requirements.md` (NFR1, NFR2, NFR5, NFR10 y amenazas), `tech-stack-decisions.md` (NFR8.4, NFR8.5, NFR9.4, NFR9.5), `functional-spec.md` (WF-1, WF-3, WF-12 y fronteras) y `contract-summary.md` (C2 y C4). U2 es `library`: no ejecuta autenticación ni rutas; su diseño de seguridad es la forma canónica que el servicio y la app usan para no filtrar secretos, validar de una sola manera y evolucionar sin romper consumidores. Este documento describe decisiones, no implementación.

## Modelo de seguridad del contrato

El paquete no es un punto de ejecución de seguridad, sino la **única fuente de verdad de la forma** que las superficies validan. La seguridad se reparte en tres decisiones de diseño:

1. **Minimización por construcción**: ninguna vista declara datos que no deban salir (NFR1.1, NFR10.2). Un campo sensible no puede «colarse» en una respuesta porque la forma no lo contempla y el esquema lo rechaza.
2. **Validación única y repetida**: los esquemas Zod son la fuente de forma; el servicio vuelve a comprobar antes de dominio (NFR1.2, BR2.2). No hay dos verdades de validación.
3. **Frontera de bundle**: la raíz exporta solo tipos y `./schemas` el runtime de validación, para que la app no arrastre React ni red por consumir tipos (NFR1.3, NFR9.5).

Defensa en profundidad se traduce aquí en *defensa en la frontera del contrato*: la app valida para dar mensajes tempranos, el servicio revalida como autoridad, y las vistas impiden que el estado interno cruce al cliente.

## Validación de entrada

| Esquema | Estrategia | Origen |
|---|---|---|
| `RegisterInput` | `handle` con longitud 3–30 y patrón `^[a-z0-9_]+$`; `password` 8–128; `consentAccepted` obligado a `true` (literal, no booleano libre). | NFR1.2, NFR10.1 |
| `LoginInput` | `handle` y `password` presentes; sin reglas de formato en el login para no filtrar la política de registro. | NFR1.2 |
| `OpinionInput` | `work.type` en `{cancion, album, artista}`; `rating` 0.5–5 en pasos de 0.5; `text` 1–2000; `externalId` cadena opaca sin normalizar. | NFR1.2, NFR5.1 |
| `CommentInput` | `text` 1–1000 no en blanco; `idempotencyKey` opcional. | NFR1.2 |
| `PaginationQuery` | `limit` entero 1–50 con defecto 20; `cursor` opaco opcional. | NFR6.1 |

**Decisión de estrictez por dirección.** Los esquemas de **petición** son estrictos (rechazan campos desconocidos) porque una entrada inesperada es un error del cliente. Los esquemas de **respuesta** son permisivos (ignoran campos desconocidos) porque la compatibilidad aditiva de NFR9.1 exige que un consumidor viejo tolere un campo nuevo. Esta asimetría es la que permite evolucionar `/api/v1` sin romper dispositivos ya instalados.

## Exposición de datos y secretos

- **Vistas de lectura**: `UserView`, `AuthorView`, `OpinionView`, `CommentView`, `ActivityView` y `HealthResponse` no declaran contraseña, hash, refresh plano, token de Spotify, client secret ni correo (NFR1.1, NFR10.2). El esquema es la barrera: añadir un campo sensible obliga a editar la forma, lo que es una decisión visible en revisión.
- **Sesión**: `SessionView` expone `accessToken`, `refreshToken`, `expiresIn` y `user`; nunca hash de refresh, `familyId` ni fechas internas de revocación (NFR2.1, NFR2.2). El refresh plano solo viaja en la respuesta que lo emite; renovación y cierre no lo reexponen como dato interno.
- **Obra externa**: `WorkView.externalId` es texto opaco y público; no es credencial (NFR1.4). Se conserva tal cual, sin normalización (NFR5.1).
- **Salud**: `HealthResponse` informa `status` y `database` sin datos de cuentas ni secretos (NFR7.1).

## Integridad y evolución segura

- **Versionado aditivo**: los campos nuevos son opcionales; un cambio incompatible no se publica bajo `/api/v1`, se reserva para `/api/v2` (NFR9.1). Esto evita romper silenciosamente a consumidores desplegados (amenaza del `security-requirements.md`).
- **Alias transitorios**: `userId`, `workId`, `workTitle`, `workArtist` y `details[]` son opcionales y puentes; el código nuevo usa `id`, `work` y `field` (NFR9.2). El contrato no permite dos verdades: la forma canónica es la de referencia y el alias nunca se vuelve fuente.
- **Consentimiento**: `RegisterInput` no admite crear cuenta sin `consentAccepted: true` (NFR10.1). La evidencia de consentimiento la persiste el servicio (C1, `ConsentRecord`); el contrato solo garantiza que la petición no puede omitirlo.

## Cabeceras y transporte

El paquete no emite cabeceras HTTP (no es una superficie). El contrato define que la API usa `Authorization: Bearer <accessToken>` y que solo registro, acceso, renovación y salud son públicos (C4, Q4-A). El transporte es HTTP local dentro de la red del portátil; no hay staging, nube ni túnel (NFR9.3, regla del equipo). Las cabeceras de seguridad concretas son responsabilidad de la superficie HTTP (U3), no de la forma compartida.

## Controles de cumplimiento

| Control | Cómo se cumple en el contrato | NFR |
|---|---|---|
| Consentimiento previo | `consentAccepted` obligado a `true` en `RegisterInput`. | NFR10.1 |
| Minimización de datos | Vistas sin correo ni datos internos de sesión. | NFR10.2 |
| Trazabilidad de datos personales | Ninguna vista declara campos personales innecesarios; el `handle` es el identificador público. | NFR10.2 |
| Calidad como puerta | TypeScript estricto, ESLint y Prettier en el paquete; Vitest con cadencia `test-after`. | NFR8.1, NFR8.2 |

## Riesgos residuales

- **Arrastre de runtime al bundle móvil**: mitigado por la separación raíz/`./schemas` (NFR1.3, NFR9.5); si un consumidor importa el subpath equivocado, el riesgo vuelve. Se vigila con la regla de frontera por directorio de ESLint.
- **Divergencia de validación**: mitigada porque los esquemas son la única fuente (NFR1.2); si el servicio escribiera validación propia en paralelo, reaparece la amenaza.
- **Alias que se vuelven permanentes**: mitigado por la regla de que son opcionales y transitorios (NFR9.2); su retirada futura es un cambio aditivo planificado, no un rompimiento.

## Trazabilidad de diseño

Cada requisito detallado de `security-requirements.md` se mapea a una solución concreta en `traceability.json`. Los NFR centrados en runtime del servicio (NFR3 fiabilidad, NFR4 concurrencia y consistencia) se marcan `N/A` para U2 con su razón: los implementan las unidades de servicio y el esquema de U1, no el paquete de contratos.
