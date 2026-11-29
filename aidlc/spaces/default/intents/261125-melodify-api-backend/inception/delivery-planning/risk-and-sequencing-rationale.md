# Justificación de secuencia y riesgos — Backend de Melodify

> Por qué los Bolts van en el orden de `bolt-plan.md`. Un **Bolt** es una pasada de construcción que termina en algo que corre y se demuestra. La **DAG** es el grafo de dependencias entre unidades que produce `unit-of-work-dependency.md`: dice qué se puede construir antes que qué.

## Heurística elegida

Se combinan dos heurísticas, sin desviarse de la DAG:

1. **Esqueleto primero** (walking skeleton, Cockburn): el primer tramo que corre de punta a punta (U3) se construye y se aprueba como tramo real antes de añadir capacidades. En este intento lo manda la práctica del equipo (`team-practices.md` §Walking Skeleton): el esqueleto está activado para el alcance `feature`.
2. **Valor primero** para el resto: una vez probado el esqueleto, se construye primero lo que más valor social aporta (U4: perfiles, me gusta, comentarios, seguimientos, actividad) y después el adaptador de app (U5), que depende de U4 de todos modos.

No se usa **WSJF** (Weighted Shortest Job First: puntuar valor y urgencia contra tamaño) de forma formal. Con una DAG casi lineal y un equipo de 10-20 horas semanales, el orden ya lo fija la topología; el único juicio económico real es «esqueleto antes que features», y eso ya está decidido.

## Por qué este orden

| Paso | Por qué va aquí |
|---|---|
| B1 (U1+U2) | El esquema y las migraciones son la mayor preocupación declarada (Q4-A) y la base de toda persistencia; nada más puede guardar antes. Los contratos son la base que consumen servicio y app. |
| B2 (U3) | El esqueleto demuestra temprano el criterio de terminado del intento: dos dispositivos, misma red local. Si falla, se recalibra antes de construir encima. |
| B3 (U4) | Depende de U3; aporta el grueso del valor social sobre la base ya probada. |
| B4 (U5) | Depende de U4; se construye contra rutas reales, no contra dobles (Q7-A de Units Generation). |

## Desviación del orden topológico

Ninguna. El orden B1 → B2 → B3 → B4 es un ordenamiento topológico válido de la DAG: U1 y U2 antes que U3; U3 antes que U4; U4 antes que U5.

## Registro de riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Migración de esquema errónea o sin reversión | Media | Alto | Migración y reversión revisadas en el mismo PR; pruebas sobre PostgreSQL local; B1 va primero. |
| El recorrido de dos dispositivos no funciona en la red local | Media | Alto | Checkpoint de esqueleto con comando de verificación real; parar y recalibrar si falla. |
| Fallo de seguridad en cuentas o sesión (Argon2id, JWT, refresh rotatorio) | Media | Alto | Reglas de autenticación en pruebas; revisión en el gate; refresh rotatorio con revocación de familia. |
| Doble envío duplica comentarios o me gusta | Media | Medio | Idempotencia probada con doble llamada; restricciones únicas en el esquema. |
| El adaptador de app pierde lo escrito al degradar | Baja | Medio | Respaldo de solo lectura, «Reintentar» y pruebas de estado sin conexión. |
| Capacidad del equipo (10-20 h/semana) se reparte de más | Media | Medio | Ejecución serial, un Bolt a la vez; gates para revisar, no para añadir trabajo. |
| La iniciativa competidora absorbe tiempo | Media | Medio | Recordar en cada gate la prioridad de este intento; renegociar alcance solo con aprobación explícita. |
