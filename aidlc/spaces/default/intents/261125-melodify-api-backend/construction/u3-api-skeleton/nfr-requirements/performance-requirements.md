# Requisitos de rendimiento detallados — u3-api-skeleton

> Proveniencia: `functional-spec.md` (W1–W8, superficies y fronteras) y `rules.md` de `functional-design/`; `requirements.md` (FR1–FR9 y NFR1–NFR10); `contract-summary.md` (C3 y C4); `technology-stack.md`; y las reglas activas del espacio. U3 es `service` y es el primer tramo que corre de punta a punta: cuentas, publicación, lectura, feed y salud sobre el único servicio Fastify.

U3 no fija objetivos numéricos de latencia ni de utilización de recursos: NFR6 los excluye y A5 los deja fuera de alcance. Lo que sí fija son los **límites de trabajo**: nada espera indefinidamente y ninguna respuesta crece sin tope. Un objetivo inventado aquí sería una promesa que nadie puede verificar con dos dispositivos en una red local; un límite de trabajo, en cambio, se comprueba con una prueba.

## NFR6 — Rendimiento y escalabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR6.1 | No se declara objetivo numérico de latencia ni de utilización de CPU o memoria. El único plazo que el servicio se obliga a respetar es el que la app ya espera: 10 s por petición antes de mostrar el error con «Reintentar». | NFR6, A5, C4 (Q5-A) | Ninguna ruta de la superficie tarda más de 10 s en responder o en fallar; la prueba más lenta de la suite —registro y acceso con Argon2id real— queda por debajo de ese plazo. |
| NFR6.2 | El coste de Argon2id se mantiene en los parámetros ya fijados (19 MiB de memoria, dos pasadas, paralelismo 1) y no se añade una segunda derivación por petición. | NFR1, NFR6, BR1.2, `apps/api/src/lib/passwords.ts` | Registro y acceso ejecutan una sola derivación cada uno; la suite los ejecuta con Argon2id real y ambos terminan dentro del plazo de NFR6.1. |
| NFR6.3 | La vista de opinión se compone sin una consulta por elemento: autor y obra se resuelven junto con la opinión, de modo que una página de 20 cuesta lo mismo en consultas que una de 1. | NFR6, BR3.5, BR4.1, BR4.2 | Una página de 20 opiniones del feed y otra de 1 ejecutan el mismo número de consultas a la base; ninguna prueba observa un patrón N+1 al crecer la página. |
| NFR6.4 | Mientras U4 no exista, `likeCount` y `commentCount` se devuelven en cero sin consultar las tablas `likes` ni `comments`. | NFR6, BR3.5, `functional-spec.md` §Fronteras con otras unidades | Las respuestas de opinión y de feed llevan `likeCount: 0` y `commentCount: 0`, y la consulta de la página no toca `likes` ni `comments`. |

## Fuera de esta etapa

Los objetivos de latencia por ruta (p50/p95), las pruebas de carga y el perfilado de memoria se aplazan hasta que exista un objetivo medible que los justifique: hoy A5 los excluye. Anotarlos como pendientes sería prometer trabajo que ninguna puerta de este intento va a comprobar.
