# Preguntas de Delivery Planning — Backend de Melodify

> Preguntas para fijar la secuencia de construcción (el plan de Bolts) del intent `261125-melodify-api-backend`. Un **Bolt** es una pasada de construcción sobre una o varias Unidades de Trabajo que termina en algo que corre y se puede demostrar. Lo ya decidido en `unit-of-work.md`, `unit-of-work-dependency.md`, `contract-summary.md` y `team-practices.md` no se repite; aquí solo quedan los puntos abiertos. La DAG de unidades es casi lineal: U1 (esquema) y U2 (contratos) habilitan; U3 (esqueleto) depende de ambas; U4 (social) depende de U3; U5 (adaptador de app) depende de U4.

## Q1. [Entrega] Agrupación y tamaño de los Bolts

Cinco unidades, un solo servicio desplegable y un equipo pequeño que trabaja de una unidad a la vez. Falta decidir cómo se agrupan en Bolts para que cada uno deje algo demostrable.

- A. Cuatro Bolts: B1 base (U1+U2), B2 esqueleto (U3), B3 social (U4), B4 adaptador (U5) (Recomendado)
- B. Cinco Bolts, uno por unidad (U1, U2, U3, U4, U5), el máximo de pasos pequeños
- C. Tres Bolts: B1 base (U1+U2), B2 servicio completo (U3+U4), B3 adaptador (U5)
- X. Other (please specify)

[Answer]: A

## Q2. [Entrega] Paralelismo entre Bolts

La DAG permite construir U1 y U2 a la vez, pero el equipo afirmó ejecución individual con 10-20 horas semanales. Falta fijar si algún Bolt avanza en paralelo.

- A. Serial estricto: un Bolt activo a la vez, en orden topológico (Recomendado)
- B. Permitir U1 y U2 en paralelo en su Bolt base, y serial el resto
- C. Otro reparto de paralelismo (describir)
- X. Other (please specify)

[Answer]: A

## Q3. [Entrega] Dependencias externas que puedan bloquear

El servicio y PostgreSQL corren solo en el portátil y el backend no llama a Spotify (solo guarda tipo e ID externo). Falta confirmar que nada fuera del equipo bloquea un Bolt.

- A. Nada externo bloquea: el trabajo es autocontenido en el portátil (Recomendado)
- B. Hay una dependencia externa que debo declarar (indicar cuál, quién la posee y qué Bolt bloquea)
- X. Other (please specify)

[Answer]: A

## Q4. [Entrega] Qué preocupa más, para atacarlo antes

El plan ordena los Bolts para reducir riesgo temprano. Falta saber qué parte te preocupa más.

- A. El esquema y las migraciones (U1), por ser la base de toda persistencia
- B. El recorrido real en dos dispositivos del esqueleto (U3), por ser el criterio de terminado
- C. La seguridad de cuentas y sesión (Argon2id, JWT, refresh rotatorio)
- D. El adaptador de app y su respaldo sin conexión (U5)
- X. Other (please specify)

[Answer]: A
