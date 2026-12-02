# Preguntas — NFR Requirements — u1-schema-base

> Proveniencia: `functional-spec`, `rules`, `requirements.md`, `contract-summary`, `technology-stack.md` y las reglas activas del espacio. Esta unidad es `spec` y no implementa rutas ni pantallas.

## Open questions

None.

## Decisiones heredadas

- No se fija objetivo numérico de latencia ni disponibilidad: `requirements.md` NFR6 y A5 lo excluyen explícitamente.
- El stack ya está decidido en `technology-stack.md` y en los ADR-001 a ADR-006 de `decisions.md`; esta pasada solo lo confirma para el esquema.
- U1 no abre repositorio nuevo: el esquema viaja dentro de `apps/api`.
- Los tiempos de sesión, el sobre de error, el cursor opaco y el timeout de 10 s ya están fijados en `contract-summary`.
- La verificación sigue siendo funcional entre dos dispositivos en la red local; no se introducen SLO numéricos artificiales.

## Supuestos aplicados

- Los IDs detallados `NFRx.y` de esta pasada son requisitos de diseño de esquema y de las unidades que lo consumen, no una promesa de rendimiento medible en U1.
- Las responsabilidades que U1 no ejecuta por ser una unidad `spec` se declaran `N/A` en la tabla de trazabilidad con su razón, sin rebajar ningún requisito.
