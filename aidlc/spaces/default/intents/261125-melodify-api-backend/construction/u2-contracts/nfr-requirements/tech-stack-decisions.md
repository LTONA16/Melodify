# Decisiones de stack tecnológico — u2-contracts

> Proveniencia: `requirements.md` (NFR6, NFR8, NFR9), `contract-summary.md` (C2 y C4), `functional-spec.md` y `rules.md` de `functional-design/`, y `technology-stack.md`. U2 no introduce dependencias nuevas de runtime: confirma el stack existente para el paquete `packages/contracts`.

## Decisiones confirmadas

| ID | Decisión | Justificación | Alternativa rechazada |
|---|---|---|---|
| NFR8.4 | `@melodify/contracts` usa Zod 4.6.7 como única fuente de validación y tipos TypeScript; la raíz exporta tipos y `./schemas` exporta los esquemas. | C2 declara a U2 como única fuente de las formas; `technology-stack.md` ya fija Zod como validación y documentación HTTP. | Duplicar validación en el servicio y en la app; generaría dos verdades divergentes. |
| NFR8.5 | TypeScript estricto, ESLint con `eslint-config-expo` (incluidas las reglas de frontera por directorio), Prettier y Vitest para las pruebas de esquema. | Es la configuración del repositorio y las puertas de CI ya afirmadas; el paquete no necesita otra herramienta. | Añadir otro framework de pruebas o formato; duplicaría reglas y puertas. |
| NFR9.4 | El paquete permanece en `packages/contracts` dentro del monorepo npm workspaces; no se crea repositorio ni paquete publicado. | C2 y `unit-of-work.md` fijan la ubicación; U3, U4 y U5 lo consumen por workspace. | Publicar un paquete externo; añadiría un registro y un ciclo de release que el alcance local no necesita. |
| NFR9.5 | El paquete no declara dependencias de runtime más allá de Zod: sin React, sin cliente HTTP y sin acceso a red. | BR2.3 y NFR9 exigen que la app no arrastre runtime de validación ni interfaz por usar los tipos. | Importar React o `fetch` desde el paquete; rompería la frontera y el bundle móvil. |
| NFR6.2 | La paginación se expresa con `CursorPage` y `PaginationQuery`; el paquete no introduce caché ni lógica de rendimiento. | NFR6 no fija latencia numérica y A5 lo excluye; el contrato solo acota el tamaño de página. | Añadir caché o índices en el contrato; no es su responsabilidad y no hay objetivo medible. |
| NFR7.2 | La observabilidad no se implementa en el paquete; solo se define la forma `HealthResponse` que el servicio rellena. | U2 es `library`: no tiene proceso ni logs; la observabilidad corresponde a U3. | Instrumentar tracing o métricas en el paquete; excede su alcance y no aporta al contrato. |

## Restricciones de compatibilidad

- La API permanece bajo `/api/v1`; cualquier cambio incompatible obliga a `/api/v2` (BR6.2, NFR9.1).
- Los alias de compatibilidad son opcionales y transitorios; el código nuevo usa `id`, `work` y `field` (BR6.3, NFR9.2).
- El paquete se consume desde Expo Go sin módulos nativos; no hay staging, nube ni túneles (NFR9.3).

## Sin cambios de dependencias

Esta pasada no instala paquetes, no modifica `package.json`, no añade repositorio al intento y no introduce secretos. El trabajo se limita a documentar las decisiones que U2 hereda y que las unidades consumidoras ejecutan.
