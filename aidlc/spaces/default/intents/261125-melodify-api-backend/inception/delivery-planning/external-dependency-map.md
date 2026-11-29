# Mapa de dependencias externas — Backend de Melodify

> Qué fuera del equipo podría bloquear un **Bolt** (una pasada de construcción que termina en algo que corre). El trabajo es autocontenido en el portátil: no hay entornos remotos, ni staging, ni nube, ni túnel, ni publicación en tiendas.

## Dependencias externas que bloquean

| Elemento | Quién lo posee | Tiempo de espera | Bolt bloqueado | Si se retrasa |
|---|---|---|---|---|
| Ninguna | — | — | — | — |

No hay dependencias externas que bloqueen. Q3-A lo confirma.

## Prerrequisitos locales (no externos)

| Elemento | Quién lo posee | Bolt afectado | Si falta |
|---|---|---|---|
| Docker con `postgres:16-alpine` en el portátil | El propio equipo | B1 y todos los siguientes | Arrancar el contenedor antes de migrar y probar; no hay proveedor externo. |
| Servicio local y Expo Go en el teléfono Android | El propio equipo | B2, B3 y B4 (recorrido real) | Arrancar el servicio y abrir la app; el recorrido de dos dispositivos es manual. |

## Dependencias que no bloquean ningún Bolt del backend

| Elemento | Por qué no bloquea |
|---|---|
| Catálogo de Spotify | Es del lado de la app (búsqueda); el backend solo guarda tipo e ID externo y no llama a Spotify. Sin sesión de Spotify, la app usa el catálogo de ejemplo. |
| GitHub Actions (CI) | Es del propio equipo y valida, nunca publica. Si no está disponible, las mismas puertas (`typecheck`, `lint`, pruebas) se corren en local. |

## Verificación de la entrega

«Desplegar» significa arrancar el servicio local y abrir la app en el dispositivo. La entrega de cada Bolt se demuestra con el recorrido real en dos dispositivos de la misma red local, no con un despliegue remoto.
