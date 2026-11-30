# Preguntas — NFR Requirements — u2-contracts

> Proveniencia: `functional-spec`, `rules`, `requirements.md`, `contract-summary`, `technology-stack.md` y las reglas activas del espacio. Esta unidad es `library` y no implementa rutas, base de datos ni pantallas.

## Open questions

None.

## Decisiones heredadas

- No se fija objetivo numérico de latencia ni disponibilidad: `requirements.md` NFR6 y A5 lo excluyen explícitamente.
- El stack ya está decidido en `technology-stack.md`; esta pasada solo lo confirma para el paquete `packages/contracts`.
- U2 no abre repositorio ni paquete publicado nuevo: vive en `packages/contracts` dentro del monorepo.
- Los tiempos de sesión, el sobre de error, el cursor opaco y el timeout de 10 s ya están fijados en `contract-summary`.
- La verificación sigue siendo funcional entre dos dispositivos en la red local; no se introducen SLO numéricos artificiales.

## Supuestos aplicados

- Los IDs detallados `NFRx.y` de esta pasada describen la forma canónica del contrato, no una promesa de rendimiento medible en U2.
- NFR3 (fiabilidad) y NFR4 (concurrencia y consistencia) se declaran `N/A` en la tabla de trazabilidad con su razón: los implementan las unidades de servicio y el esquema de U1, no el paquete de contratos. Ningún requisito se rebaja.
