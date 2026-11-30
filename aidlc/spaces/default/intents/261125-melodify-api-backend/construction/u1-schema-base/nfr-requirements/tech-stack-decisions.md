# Decisiones de stack tecnológico — u1-schema-base

> Proveniencia: `requirements.md` (NFR6, NFR8, NFR9), `contract-summary.md` (C1), `functional-spec.md` y `rules.md` de `functional-design/`, `technology-stack.md` y ADR-001 a ADR-006 de `decisions.md`. U1 no introduce dependencias nuevas: confirma el stack existente para la migración inicial de esquema y su reversión.

## Decisiones confirmadas

| ID | Decisión | Justificación | Alternativa rechazada |
|---|---|---|---|
| NFR9.4 | PostgreSQL 16 sobre `postgres:16-alpine` en Docker local, con Prisma 6.19.3 como ORM y migraciones SQL revisables. | Es el stack ya implementado en `apps/api`; U1 solo define esquema y no añade infraestructura remota. | Cambiar de motor o pasar a un servicio gestionado; contradice NFR9 y la regla permanente sin entornos remotos. |
| NFR9.5 | El esquema viaja dentro de `apps/api`; U1 no crea paquete ni repositorio nuevo. | C1 declara a U1 como dueño del esquema compartido por U3 y U4. | Extraer el esquema a un paquete independiente; añadiría una frontera sin consumidor propio. |
| NFR9.6 | La migración inicial y su reversión se entregan juntas; los cambios posteriores son migraciones nuevas. | ADR-006 y BR7.5 exigen reversión revisada y conservación de la base existente. | Editar una migración aplicada o recrear el volumen; no ofrece vuelta atrás documentada. |
| NFR8.4 | TypeScript estricto, ESLint con `eslint-config-expo`, Prettier y Vitest con cobertura v8 en `apps/api`. | Es la configuración del repositorio y las puertas de CI ya afirmadas. | Añadir otra herramienta de formato o pruebas; duplicaría reglas y puertas. |
| NFR8.5 | Las pruebas de esquema usan Vitest con `TEST_DATABASE_URL` contra PostgreSQL local de prueba. | NFR8 y la puerta de equipo exigen ejecutar la base de prueba en CI sin servicios externos. | Usar una base en memoria o dobles de base; no comprobaría restricciones reales de PostgreSQL. |
| NFR6.3 | La paginación se apoya en el cursor opaco de C3/C4 y en un máximo de 50 elementos; no se introduce caché. | NFR6 no fija latencia numérica y el volumen es local y acotado. | Añadir Redis o una caché de respuestas; aumentaría complejidad sin objetivo medible. |
| NFR7.4 | La observabilidad de U1 se limita a permitir la comprobación de salud de C4; los logs y alertas se definen en U3 y U4. | U1 es `spec`, no expone proceso ni rutas. | Inventar dashboards o SLO numéricos en U1; contradice A5 y NFR6. |

## Restricciones de compatibilidad

- La API permanece bajo `/api/v1`; cualquier cambio incompatible obliga a `/api/v2`.
- Swagger UI se sirve solo fuera de producción.
- La app continúa dentro de las APIs disponibles en Expo Go; U1 no afecta al paquete móvil.
- Ningún cambio de esquema se considera listo sin su migración de reversión revisada y la autorización de quien aprueba el PR.

## Sin cambios de dependencias

Esta pasada no instala paquetes, no modifica `package.json`, no añade repositorio al intento y no introduce secretos. El trabajo se limita a documentar las decisiones que U1 hereda y que las unidades de servicio ejecutarán.
