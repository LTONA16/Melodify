# Requisitos de escalabilidad detallados — u3-api-skeleton

> Proveniencia: `functional-spec.md` (W6, W7 y §Fronteras) y `rules.md` de `functional-design/`; `requirements.md` (FR4.3 y NFR6); `contract-summary.md` (C1, C3 y C4); `technology-stack.md`; y las reglas activas del espacio. U3 atiende a dos dispositivos en la misma red local con un solo proceso Fastify y un PostgreSQL en Docker.

La escala de este intento es conocida y pequeña: dos dispositivos, un portátil, sin entornos remotos. No hay proyección de crecimiento que justifique una estrategia de escalado horizontal, ni caché, ni colas. Lo que la unidad sí debe garantizar es que **el coste de una lectura crece con la página y no con el contenido**: la paginación acota el trabajo y los índices que U1 ya creó lo sirven sin ordenar en memoria.

## NFR6 — Rendimiento y escalabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR6.5 | Toda lista de la superficie es paginada: `limit` por defecto 20, máximo 50, y la consulta pide como mucho un elemento más que el límite para decidir si hay página siguiente. Ninguna ruta devuelve una colección sin tope. | NFR6, FR4.3, BR5.2, C4 (`Limit`) | El feed y las opiniones de una obra piden `take = limit + 1` con `limit` entre 1 y 50; una prueba con más de 50 opiniones devuelve 20 por defecto, respeta un `limit` explícito y rechaza 51 con `422`. |
| NFR6.6 | El recorrido de las listas se apoya en los índices que U1 ya creó —`opinions(createdAt desc, id desc)` para el feed y `opinions(workId, createdAt desc, id desc)` para las de una obra— sin añadir índices ni migración en U3. | NFR6, BR5.2, C1, `apps/api/prisma/schema.prisma` | La unidad no incluye migración ni cambio de esquema; las dos consultas de listado ordenan por las columnas indexadas y desempatan por `id`. |
| NFR6.7 | Un solo cliente de base de datos por proceso, compartido por todas las peticiones. Sin cliente por petición, sin caché externa y sin Redis. | NFR6, NFR9, `apps/api/src/plugins/prisma.ts` | El proceso crea un `PrismaClient` y lo cierra en `onClose`; ninguna ruta construye su propio cliente ni se añade una dependencia de caché. |
| NFR6.8 | El crecimiento de datos es local y acotado: no hay trabajo de archivado, compactación ni retención en U3. La única vía de reducción es el borrado de cuenta, que pertenece a U4. | NFR6, FR8.2, `functional-spec.md` §Fronteras | La unidad no introduce procesos programados ni tareas de limpieza; el borrado de cuenta sigue fuera de su superficie. |

## Por qué no hay estrategia de escalado

Escalar horizontalmente exigiría estado compartido de sesión (hoy el refresh vive en la base), balanceo y un despliegue que este intento prohíbe por regla permanente del equipo. Añadir esa maquinaria ahora sería construir para una carga que no existe y que el alcance excluye explícitamente. Si algún día llega, el cambio empieza por C1 y C4, no por una caché en U3.
