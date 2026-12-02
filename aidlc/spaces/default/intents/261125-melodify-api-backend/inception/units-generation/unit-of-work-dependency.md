# Dependencias entre unidades — Backend de Melodify

> Topología de la DAG de unidades, no una secuencia de construcción recomendada: la secuencia la elige Delivery Planning (etapa 2.9) a partir de esta DAG. La descomposición se apoya en `components.md`, `decisions.md` y `requirements.md`.

## Grafo de dependencias

```mermaid
flowchart LR
  u1["U1 · u1-schema-base"]
  u2["U2 · u2-contracts"]
  u3["U3 · u3-api-skeleton"]
  u4["U4 · u4-api-social"]
  u5["U5 · u5-app-adapter"]

  u3 --> u1
  u3 --> u2
  u4 --> u1
  u4 --> u2
  u4 --> u3
  u5 --> u2
  u5 --> u3
  u5 --> u4
```

Text fallback: `u1-schema-base` y `u2-contracts` no dependen de nadie. `u3-api-skeleton` depende de ambas. `u4-api-social` depende del esquema, de los contratos y del esqueleto. `u5-app-adapter` depende de los contratos y de las rutas reales de `u3-api-skeleton` y `u4-api-social`.

## Bloque de aristas (machine-readable)

```yaml
units:
  - name: u1-schema-base
    kind: spec
    depends_on: []
  - name: u2-contracts
    kind: library
    depends_on: []
  - name: u3-api-skeleton
    kind: service
    depends_on: [u1-schema-base, u2-contracts]
  - name: u4-api-social
    kind: service
    depends_on: [u1-schema-base, u2-contracts, u3-api-skeleton]
  - name: u5-app-adapter
    kind: ui
    depends_on: [u2-contracts, u3-api-skeleton, u4-api-social]
```

## Puntos de integración

| De | A | Qué cruza | Mecanismo |
|---|---|---|---|
| `u3-api-skeleton` | `u1-schema-base` | Tablas, claves y restricciones únicas | Prisma sobre PostgreSQL local |
| `u3-api-skeleton` | `u2-contracts` | Esquemas Zod y tipos de cuentas, opiniones, feed y error | Paquete TypeScript compartido |
| `u4-api-social` | `u1-schema-base` | Tablas de perfil, me gusta, comentarios, seguimientos y consentimiento | Prisma sobre PostgreSQL local |
| `u4-api-social` | `u2-contracts` | Esquemas y tipos sociales y de perfil | Paquete TypeScript compartido |
| `u4-api-social` | `u3-api-skeleton` | Cuentas, opiniones y el esquema de cursor del feed | Llamadas internas entre componentes del mismo servicio |
| `u5-app-adapter` | `u2-contracts` | Tipos y esquemas de petición y respuesta | Paquete TypeScript compartido |
| `u5-app-adapter` | `u3-api-skeleton` y `u4-api-social` | Rutas reales de `/api/v1` | HTTP |

## Oportunidades de paralelismo

- **`u1-schema-base` y `u2-contracts` no dependen entre sí**: existe un ordenamiento topológico válido que las construye en paralelo, cada una en su copia del proyecto.
- **Preferencia registrada (Q5-A)**: el equipo eligió construir en orden topológico estricto, una unidad a la vez. Delivery Planning decide la secuencia concreta; esta DAG no la recomienda.

## El tramo del esqueleto

`u1-schema-base` y `u2-contracts` son unidades base habilitadoras: no corren por sí solas. La primera unidad que constituye un tramo integrado que corre de verdad es **`u3-api-skeleton`**, que depende de ambas. Por eso el checkpoint de esqueleto del equipo (crear cuenta real, publicar una opinión desde un dispositivo y verla en el segundo) se demuestra sobre `u3-api-skeleton`, después de que el esquema y los contratos estén en su sitio. `u4-api-social` y `u5-app-adapter` se construyen encima, sobre la base ya probada.
