# Componentes lógicos — u2-contracts

> Proveniencia: `functional-spec.md` (fronteras `ContractsComponent`, `HttpApiComponent`, `MobileClientComponent`; WF-12), `contract-summary.md` (C2 y C3), `tech-stack-decisions.md` (NFR9.4, NFR9.5) y `security-requirements.md` (NFR1.3, NFR8). U2 es `library`: este inventario describe los módulos lógicos del paquete y dónde se aplican los patrones de NFR, no infraestructura desplegable. El despliegue (monolito Fastify + PostgreSQL local) lo deciden U3 y U1.

## Inventario de componentes lógicos

| Componente | Tipo | Responsabilidad | Consumidores | Frontera |
|---|---|---|---|---|
| `contracts/root` | Módulo de tipos | Publica solo tipos TypeScript (vistas, entradas, sobres, paginación). Cero runtime. | U3, U4, U5 | Importable sin arrastrar validación ni interfaz. |
| `contracts/schemas` | Módulo de esquemas | Publica los esquemas Zod de petición, respuesta, error y paginación. Runtime de validación. | U3, U4 (servicio); U5 solo si valida en cliente | Subpath separado del root. |
| `contracts/error` | Forma compartida | `ErrorEnvelope` único `{ error: { code, message, field? } }`. | Servicio y app | Sin lógica; solo forma. |
| `contracts/pagination` | Forma compartida | `PaginationQuery` y `CursorPage`; cursor opaco. | Servicio y app | Sin lógica de paginación; solo forma. |
| `contracts/views` | Forma compartida | `UserView`, `AuthorView`, `WorkView`, `OpinionView`, `CommentView`, `LikeView`, `ActivityView`, `SessionView`, `HealthResponse`. | Servicio y app | Sin secretos ni datos internos. |

El paquete **no** contiene `ContractsComponent` como servicio ejecutable: es un conjunto de módulos publicados por `packages/contracts` dentro del monorepo npm workspaces (NFR9.4). No se publica en un registro ni se despliega.

## Fronteras y dominios de fallo

- **Frontera raíz ↔ `./schemas`.** Es la frontera de seguridad y de bundle: los tipos viven en la raíz y no ejecutan nada; los esquemas viven en el subpath y son el único runtime. Un consumidor que solo necesita tipos no paga el costo de validación (NFR1.3, NFR9.5).
- **Frontera paquete ↔ consumidores (C2).** U2 es proveedor de U3, U4 y U5. Un cambio de forma obliga a recompilar ambos lados (servicio y app). No hay frontera de red propia: el paquete no abre conexiones.
- **Frontera con el esquema de datos (C1).** U2 describe la forma pública; U1 posee las tablas. Un cambio de columna que altere una vista debe reflejarse en C2, pero U2 nunca toca la base.
- **Frontera con la interfaz interna (C3).** U4 consume `getUserView`, `getOpinionView`, `encodeCursor` y `decodeCursor` de U3; el paquete solo define las formas que esas operaciones devuelven.

## Mapa de radio de impacto (blast radius)

| Cambio en U2 | Impacto | Mitigación |
|---|---|---|
| Añadir un campo opcional a una vista | Recompila U3, U4, U5; consumidores viejos lo ignoran. | Compatibilidad aditiva bajo `/api/v1` (NFR9.1). |
| Cambiar un campo obligatorio | Rompe servicio y app a la vez. | Obliga a `/api/v2`; no se hace bajo `/api/v1` (NFR9.1). |
| Retirar un alias (`userId`, `workId`, `details[]`) | Rompe consumidores que aún lo usan. | Los alias son opcionales y transitorios; retirada planificada como cambio aditivo (NFR9.2). |
| Importar React/red desde el root | Arrastra runtime al bundle móvil. | Regla de frontera por directorio; root solo tipos (NFR1.3, NFR9.5). |
| Cambiar la forma de `ErrorEnvelope` | Rompe el manejo de errores en toda la app. | Sobre único y estable; extensión aditiva. |

El radio de impacto de un cambio incompatible es **todo el sistema** (servicio + app), porque U2 es la única fuente de formas. Por eso la estrategia de aislamiento no es particionar el paquete, sino **impedir el cambio incompatible** mediante versionado aditivo y alias transitorios.

## Recursos compartidos

- **El paquete mismo** es el recurso compartido: una sola copia en el monorepo consumida por U3, U4 y U5. No hay copia duplicada de las formas.
- **Ningún recurso externo**: sin base de datos, sin caché, sin red, sin secretos. El paquete no es un dominio de fallo de runtime; su fallo sería de compilación, no de ejecución.
- **Un solo runtime de validación**: Zod 4.6.7 (NFR8.4). No hay segundo validador.

## Estrategia de aislamiento

1. **Aislamiento de bundle**: raíz (tipos) vs `./schemas` (runtime) — la app no arrastra validación por usar tipos.
2. **Aislamiento de cambio**: versionado aditivo y alias transitorios — un cambio no rompe consumidores desplegados.
3. **Aislamiento de responsabilidad**: el paquete no ejecuta reglas de negocio, no toca datos y no expone rutas; cada unidad consumidora implementa su parte (NFR8.5, NFR9.5).

## Relación con las etapas siguientes

`logical-components.md` conecta el diseño de NFR con la generación de código: los módulos `root`, `schemas`, `error`, `pagination` y `views` son las unidades de archivo que Code Generation materializa bajo `packages/contracts/src/`. Infrastructure Design no aplica patrones de NFR aquí porque U2 no se despliega; su contexto arquitectónico (monolito Fastify + PostgreSQL local) lo aportan U1 y U3.
