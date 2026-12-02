## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-11-30T05:06:18Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/functional-spec.md > Máquinas de estado, fila `ConsentRecord` | La máquina de estado declara los estados `vigente` y `eliminada` para `ConsentRecord`, pero `entities.md` ENT-003 no tiene ningún atributo que represente `eliminada` y BR7.2 y WF-10 eliminan la fila. Además, la restricción de ENT-003 «No existe cuenta sin evidencia de consentimiento» queda falsa para la cuenta anonimizada, que conserva la fila `User`. | Fijar un único tratamiento para el consentimiento al borrar: borrar la fila y retirar el estado `eliminada` de la máquina, ajustando la restricción de ENT-003 para cuentas activas; o conservar un registro sin evidencia con un campo que represente `eliminada`. Alinear `entities.md`, `rules.md` y `functional-spec.md` con esa decisión. | New |
| R-02 | Major | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/rules.md > BR4.3 | BR4.3 solo evita el doble comentario cuando la petición trae `idempotencyKey`, y el contrato C4 declara esa clave opcional. Un reenvío sin clave crea dos filas `Comment`, mientras FR7.3 y AC4.2.3 exigen que un doble envío no cree dos comentarios. | Fijar cómo se evita el duplicado también sin clave: exigirla en C4 y en el cliente, o definir una deduplicación en el servicio, y reflejarlo en BR4.3 y en la restricción de unicidad de ENT-007. | New |
| R-03 | Minor | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/functional-design-questions.md > Supuestos de diseño registrados | El supuesto que justifica añadir `idempotencyKey` a `Comment` dice que C1 habla de «campos principales», pero C1 enumera las columnas de `Comment` sin esa salvedad y no incluye la clave. | Actualizar C1 con la columna y su unicidad, o justificar la adición como un cambio de esquema acordado con el dueño del contrato; no apoyarla en una frase que C1 no contiene. | New |
| R-04 | Minor | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/entities.md > ENT-005, atributo `rating` | El atributo fija `min: 5` y `max: 50` y describe en prosa el paso de 0,5, pero no declara los valores válidos (5, 10, ..., 50) como restricción comprobable, aunque C4 ya expresa `multipleOf: 0.5`. | Añadir a ENT-005 una restricción explícita de múltiplo de 5 o la lista de décimas válidas, para que el esquema y el contrato digan lo mismo. | New |
| R-05 | Minor | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/entities.md > ENT-004, atributo `workId` | La identidad de `Work` se define como «compuesta canónicamente por tipo e ID externo» sin fijar la forma de esa composición, mientras C1 la declara clave primaria y el ID externo debe conservarse opaco y sin normalizar. | Escribir la regla exacta de composición de `workId` para que U3 pueda derivarlo del cuerpo de la petición sin inventar un formato propio. | New |
| R-06 | Minor | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/entities.md > ENT-001, atributo `passwordHash` | ENT-001 exige `passwordHash` y dice que se vuelve inutilizable al anonimizar, pero BR7.2 y la descripción de `AccountComponent` hablan de eliminar la contraseña; con `required: true` no queda claro si la columna se sobrescribe o se deja nula. | Unificar la redacción y decidir si el hash se sobrescribe con un marcador no recuperable o se elimina cambiando `required`, para que la anonimización no choque con la definición de la entidad. | New |
| R-07 | Minor | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/rules.md > BR7.5, campo `source` | BR7.5 declara como fuente `NFR3`, que trata de timeouts, transacciones y degradación, no de migraciones; la exigencia de migración nueva con reversión revisada está en las restricciones de Requirements Analysis. | Corregir la fuente de BR7.5 para que apunte a la restricción de esquema correspondiente o a la decisión ADR-006, de modo que la regla se trace al requisito real. | New |
| R-08 | Minor | aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/functional-design/rules.md > BR6.3 | BR6.3 exige desempate estable para actividad y listas, pero C3 codifica el cursor con un `id` de tipo uuid, los elementos de `ActivityPage` no exponen identificador y `Like` y `Follow` solo tienen claves compuestas. | Definir la clave estable usada como desempate en esas colecciones, por ejemplo la composición canónica de la clave compuesta, y hacerla compatible con el cursor de C3. | New |

### Validation Tool Results

| Herramienta | Resultado | Interpretación |
|---|---|---|
| Herramientas de validación declaradas por la etapa | Ninguna | La definición de `functional-design` no lista validadores; se hicieron comprobaciones de solo lectura sobre los artefactos y contratos entregados. |
| Comprobación de la frase «campos principales» en los contratos de inception | Sin coincidencias | La justificación registrada para añadir `idempotencyKey` no aparece en C1; sostiene el hallazgo menor correspondiente. |
| Comprobación de `idempotencyKey` en `contract-summary.md` | Solo aparece en la petición C4 de `/opinions/{id}/comments`; C1 no la incluye | Confirma que la deduplicación depende de un campo opcional no recogido en el esquema compartido. |
| Comprobación de restricciones de `rating` y `workId` en `entities.md` | Sin `allowedValues`/`multipleOf` para `rating`; composición de `workId` solo en prosa | Sostiene los dos hallazgos menores sobre precisión del esquema. |

### Summary

El esquema y las reglas son implementables y mayoritariamente coherentes con C1 y C4, pero dejan dos decisiones que la persona debe valorar: el destino de la evidencia de consentimiento al anonimizar y la deduplicación de comentarios sin clave de idempotencia. El resto son precisiones que conviene cerrar antes de que U3 y U4 construyan sobre esta base.
