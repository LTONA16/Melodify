# Preguntas — Units Generation

> Cómo se agrupan los ocho componentes de `components.md` en unidades que se puedan construir y probar por separado, y qué se demuestra en cada una. El alcance `feature` activa el esqueleto, así que la primera unidad tiene que ser un tramo que corra de verdad.

## Q1. [Arquitectura] Fronteras de las unidades

El diseño tiene ocho componentes: cuentas, opiniones, interacciones, seguimientos, actividad, la superficie HTTP, los contratos compartidos y el adaptador de la app. Agruparlos mal obliga a rehacer el orden de construcción; agruparlos de más añade ceremonia.

- **A. Tres unidades por despliegue**: `u1-contracts` (paquete compartido), `u2-api` (todo el servicio) y `u3-app-adapter` (adaptador de la app). Menos piezas, pero el servicio entero cae en una sola unidad y el esqueleto no se puede aislar.
- **B. Cuatro unidades con el esqueleto como primera unidad**: `u1-contracts`, `u2-api-skeleton` (cuentas, opiniones, feed y salud), `u3-api-social` (me gusta, comentarios, seguimientos y actividad) y `u4-app-adapter`. El primer tramo corre de punta a punta y el resto se construye encima.
- **C. Cinco unidades por capacidad del servicio**: `u1-contracts`, `u2-accounts`, `u3-opinions`, `u4-engagement-follow-activity` y `u5-app-adapter`. Más piezas pequeñas, más contratos entre ellas.
- **D. Siete unidades, una por componente del servicio**: `u1-contracts`, `u2-accounts`, `u3-opinions`, `u4-engagement`, `u5-follow`, `u6-activity` y `u7-app-adapter`. Máxima separación, máximo número de fronteras que mantener.
- **X. Other (please specify)**

[Answer]: B. Cuatro unidades con el esqueleto como primera unidad

## Q2. [Arquitectura] Alcance del primer tramo del esqueleto

El equipo afirmó que el esqueleto demuestra: crear una cuenta real, publicar una opinión desde un dispositivo y verla en el segundo dispositivo, con el servicio y PostgreSQL en el portátil. Falta decidir si la primera unidad incluye algo más que ese recorrido.

- **A. Solo el recorrido afirmado**: registro y acceso reales, publicar y leer una opinión, feed global y ruta de salud, más las pantallas de la app que lo usan.
- **B. El recorrido más perfiles**: añade ver y editar el perfil público, porque la tarjeta de opinión muestra el autor.
- **C. El recorrido más perfiles y edición de opinión**: deja el contenido completo en el primer tramo y solo las interacciones y los seguimientos para después.
- **X. Other (please specify)**

[Answer]: A. Solo el recorrido afirmado

## Q3. [Arquitectura] Contratos compartidos entre unidades

`packages/contracts` es la única fuente de los esquemas y tipos que comparten el servicio y la app. Cómo viaja esa fuente decide qué puede construirse en paralelo.

- **A. Contratos como unidad base**: `u1-contracts` se construye primero y cada unidad que la necesita depende de ella.
- **B. Cada unidad define sus tipos y los contratos se completan al final**, cuando ya se sabe qué se usa de verdad.
- **C. Contratos por capacidad**: cada unidad añade su parte del paquete y las demás dependen solo de lo que ya está publicado.
- **X. Other (please specify)**

[Answer]: A. Contratos como unidad base

## Q4. [Entrega] Modelo de despliegue por unidad

El servicio es hoy un monolito modular Fastify en `apps/api`, con PostgreSQL en Docker en el portátil, y la app corre en Expo Go.

- **A. Un solo servicio desplegable**: todas las unidades del servicio comparten un despliegue y una base; la app es Expo Go. Las unidades son de construcción, no de despliegue.
- **B. Servicios separados por capacidad**, cada uno con su despliegue y su base.
- **C. Híbrido**: un servicio ahora, con las fronteras preparadas para separar una capacidad más adelante si hace falta.
- **X. Other (please specify)**

[Answer]: A. Un solo servicio desplegable

## Q5. [Arquitectura] Paralelismo entre unidades

Las unidades sin dependencia entre sí pueden construirse a la vez, cada una en su propia copia del proyecto.

- **A. Solo orden topológico estricto**: una unidad a la vez, en el orden de la DAG.
- **B. Paralelismo entre unidades sin dependencia entre sí**, cuando el plan de entrega lo permita.
- **C. Paralelismo solo dentro del servicio** (las unidades sociales a la vez) y la app al final.
- **X. Other (please specify)**

[Answer]: A. Solo orden topológico estricto

## Q6. [Arquitectura] Qué unidad lleva la migración de esquema

ADR-006 fija una migración nueva con reversión revisada para los cambios de esquema (valoración en décimas, tipo de obra, perfil, consentimiento y borrado).

- **A. La unidad que primero necesita el cambio**: el tramo del esqueleto lleva la migración de lo que usa y cada unidad posterior añade la suya.
- **B. Una unidad base de esquema** que se construye antes que el resto y concentra todas las migraciones.
- **C. Una sola migración al final**, cuando todas las capacidades estén construidas.
- **X. Other (please specify)**

[Answer]: B. Una unidad base de esquema

## Q7. [Arquitectura] Dependencia del adaptador de la app

`MobileClientComponent` traduce `/api/v1` a los puertos que consumen las pantallas y sirve el respaldo local en solo lectura.

- **A. Depende de los contratos y de las rutas reales del servicio**: se construye después del tramo que expone esas rutas.
- **B. Depende solo de los contratos**: se puede construir en paralelo contra dobles de prueba.
- **X. Other (please specify)**

[Answer]: A. Depende de los contratos y de las rutas reales del servicio
