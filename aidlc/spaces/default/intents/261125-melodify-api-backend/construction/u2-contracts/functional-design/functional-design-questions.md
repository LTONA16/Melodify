# Preguntas de Diseño Funcional — u2-contracts

> No hay preguntas abiertas para esta unidad. U2 es habilitadora, no implementa historias de usuario propias (`unit-of-work-story-map.md`), y las decisiones que le corresponden ya quedaron fijadas en `unit-of-work.md`, `requirements.md`, `components.md`, `contract-summary.md` y las decisiones registradas en el intento. Abrir una ronda nueva repetiría decisiones ya tomadas.

## Decisiones heredadas que se aplican sin reabrir

- `unit-of-work.md`: U2 entrega `packages/contracts`, con tipos desde la raíz y esquemas Zod desde `./schemas`, sin React ni red en el bundle móvil.
- `unit-of-work-story-map.md`: U1 y U2 son unidades habilitadoras; ninguna es dueña de criterios de aceptación de negocio.
- `requirements.md`: FR1–FR9 y NFR1–NFR10 fijan validaciones, errores en español, paginación por cursor, privacidad y sin secretos en respuestas.
- `components.md`: `ContractsComponent` es la única fuente de esquemas y tipos compartidos por `HttpApiComponent` y `MobileClientComponent`.
- `contract-summary.md` C2: el paquete expone tipos por la raíz y esquemas por `./schemas`; C4 fija `/api/v1`, sobre de error único, cursor opaco y autenticación Bearer.
- Decisiones del intento: versionado solo aditivo bajo `/api/v1`; un cambio incompatible obliga a `/api/v2`.

## Supuestos de diseño registrados

- El paquete ya contiene una primera versión de tipos y esquemas; el diseño describe la forma canónico de destino y permite Incorporar alias aditivos donde el código actual ya usa otro nombre.
- Los campos derivados que dependen de quién mira —`followedByMe`, `likedByMe`, `isOwn`— son calculados por el servidor y nunca se aceptan como entrada del cliente.
- El contrato no transporta Spotify, client secret, contraseña, hash de contraseña ni refresh hasheado; esos valores quedan fuera de todas las vistas.
- La longitud máxima canónica del handle es 30, según `requirements.md`, aunque el código actual valida 24; la diferencia se resuelve como corrección aditiva del esquema compartido, no como nueva decisión de producto.
- La petición de registro canónica exige consentimiento afirmativo, aunque el esquema actual no lo tenga todavía; `requirements.md` FR8.1 lo fija.

## Análisis de respuestas

No hay respuestas nuevas que analizar: no hay ambigüedad, contradicción ni detalle faltante que bloquee la generación de artefactos. Las esquinas que afectan a este tramo quedan resueltas como reglas en `rules.md`: longitud y formato del handle, consentimiento obligatorio, límites de valoración y texto, ID externo opaco, paginación acotada, errores en español, campos derivados calculados por el servidor, ausencia de secretos y versionado solo aditivo.
