# Preguntas de Contract Design — Backend de Melodify

> Preguntas para fijar los contratos formales entre unidades y la superficie pública `/api/v1`. Lo ya decidido en `requirements.md`, `components.md` y `unit-of-work.md` no se repite; aquí solo quedan los puntos abiertos.

## Q1. [Arquitectura] Versionado y cambios incompatibles

El servicio vive bajo `/api/v1`. Hay que fijar cómo se tratan los cambios que rompen a la app, para que el contrato diga qué es seguro cambiar y qué no.

- A. `/api/v1` con cambios solo aditivos; un cambio incompatible obliga a `/api/v2` (Recomendado)
- B. Sin versionado formal en esta versión local; los cambios incompatibles se coordinan al recompilar app y servicio
- C. `/api/v1` con número de versión por recurso
- X. Other (please specify)

[Answer]: A

## Q2. [Arquitectura] Forma del sobre de error

FR7.1 exige errores en español con el campo responsable. Falta fijar la forma exacta del sobre que comparten servicio y app.

- A. Fijar el sobre ahora: `{ "error": { "code": string, "message": string, "field"?: string } }` (Recomendado)
- B. Fijar un sobre más rico con `details` y `requestId`
- C. Dejar la forma exacta a Functional Design; el contrato solo exige español + campo
- X. Other (please specify)

[Answer]: A

## Q3. [Arquitectura] Cursor de paginación

Feed, actividad y listas usan cursor con 20 elementos por defecto y 50 como máximo, y orden por fecha e ID. Falta fijar cómo viaja el cursor en el contrato.

- A. Cursor opaco (cadena que el cliente no interpreta); el contrato fija solo `cursor` y `limit` (Recomendado)
- B. Cursor estructurado y legible expuesto en el contrato
- X. Other (please specify)

[Answer]: A

## Q4. [Arquitectura] Autenticación por ruta

FR1.2 usa JWT de acceso. Falta fijar qué rutas son públicas y cómo viaja el token en cada petición.

- A. `Authorization: Bearer <accessToken>`; públicas solo registro, acceso, renovación y salud; el resto autenticado (Recomendado)
- B. El token viaja en una cookie en lugar de la cabecera
- C. Otro reparto de rutas públicas (describir)
- X. Other (please specify)

[Answer]: A

## Q5. [Arquitectura] Tiempo de espera y reintento por frontera

NFR3 exige timeout en cada llamada y FR7.2 exige «Reintentar» en la app. Falta fijar los valores concretos del contrato.

- A. Fijar ahora: timeout de 10 s por petición en la app y reintento manual con «Reintentar» (Recomendado)
- B. Timeout de 30 s y reintento automático una vez en fallos de red
- C. Dejar valores concretos a Functional Design; el contrato solo exige timeout y «Reintentar»
- X. Other (please specify)

[Answer]: A
