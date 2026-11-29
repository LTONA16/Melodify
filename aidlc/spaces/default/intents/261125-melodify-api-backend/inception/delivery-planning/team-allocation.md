# Asignación de equipo — Backend de Melodify

> Quién construye cada Bolt. Un **mob** es un grupo que programa junto en una sola pantalla, con conductor rotativo; en este intent **no hay mob**: el equipo afirmó ejecución individual por unidad con revisiones en las puertas (`mob-composition.md`, Q6-A). Los artefactos hablan de roles, no de nombres, porque no se dieron nombres. La asignación es de un Bolt a la vez (serial, Q2-A).

## Roles del equipo

| Rol | Cubre |
|---|---|
| Rol backend | Esquema, contratos, cuentas y sesión, opiniones, feed, interacciones y actividad |
| Rol de app | Pantallas de la app, adaptador HTTP y verificación con dos dispositivos |
| Rol de calidad | Pruebas, cobertura y puerta de CI en cada Bolt; revisión en las aprobaciones |
| Rol de privacidad | Consentimiento, borrado y rectificación bajo LFPDPPP |

## Bolt a rol

| Bolt | Responsable | Consultados | Aprobación |
|---|---|---|---|
| B1 · `bolt-01-base` | Rol backend (esquema y contratos) | Rol de privacidad (tablas de consentimiento), Rol de calidad (pruebas y CI) | Equipo por consenso |
| B2 · `bolt-02-skeleton` | Rol backend (servicio) y Rol de app (pantallas) | Rol de calidad (recorrido de dos dispositivos) | Equipo por consenso |
| B3 · `bolt-03-social` | Rol backend | Rol de privacidad (borrado y rectificación), Rol de calidad | Equipo por consenso |
| B4 · `bolt-04-adapter` | Rol de app | Rol backend (rutas reales), Rol de calidad | Equipo por consenso |

## Forma de trabajo

- Una unidad activa por tramo, salvo que una respuesta nueva cambie la decisión de paralelismo (Q2-A es serial).
- Cada Bolt termina con pruebas y puerta de CI verdes antes de pasar al siguiente.
- Las decisiones de alcance, diseño y cierre se llevan al equipo y se aprueban por consenso.
- No se programan sesiones de mob ni de pareja sin una respuesta nueva que cambie Q6 de `team-formation`.
- El rol de app prepara el acceso en el dispositivo; el rol de calidad comprueba que el contenido se ve en el segundo dispositivo de la misma red local.

## Capacidad

- Dedicación reservada de 10 a 20 horas semanales; el orden serial evita repartir la capacidad entre demasiadas unidades.
- La iniciativa competidora no desplaza este intento, pero limita el paralelismo.
