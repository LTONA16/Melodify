/**
 * Los esquemas Zod del contrato (subpath `@melodify/contracts/schemas`).
 *
 * Por qué van en un archivo aparte del índice: la app importa **solo los tipos**
 * (se borran al compilar) y no paga el peso de Zod en el bundle del móvil. El
 * servidor importa este subpath y valida con los mismos esquemas con los que
 * genera la documentación OpenAPI, así que la especificación no puede mentir.
 *
 * Asimetría de estrictez (security-design.md): los esquemas de **petición** son
 * estrictos (`z.strictObject`) y rechazan campos desconocidos; los de
 * **respuesta** son permisivos y los ignoran, para que un consumidor viejo
 * tolere un campo nuevo (NFR9.1). Esa asimetría es la que deja crecer
 * `/api/v1` sin romper dispositivos ya instalados.
 */
import { z } from "zod";

import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./pagination";

/**
 * La misma regla que usa la app para sus marcas de tiempo
 * (`packages/app-session/src/session-record.ts`): ISO 8601 con zona. `Date.parse`
 * suelto aceptaría «demo» y convertiría la comprobación en un trámite.
 */
const ISO_8601_WITH_ZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

export const isoTimestampSchema = z
  .string()
  .regex(ISO_8601_WITH_ZONE, "no es una fecha ISO 8601 con zona horaria");

/**
 * Un texto visible: entre `min` y `max` caracteres y que no sea solo espacios.
 * No recorta el valor (a diferencia de `.trim()`), porque un texto de usuario
 * debe conservarse tal cual llegó; solo se rechaza el que está en blanco.
 */
function visibleText(min: number, max: number) {
  return z
    .string()
    .min(min, `debe tener al menos ${min} caracteres`)
    .max(max, `no puede tener más de ${max} caracteres`)
    .refine((value) => value.trim().length > 0, "no puede estar en blanco");
}

export const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  version: z.string().min(1),
  database: z.enum(["up", "down"]),
});

export const apiErrorDetailSchema = z.object({
  path: z.string().min(1),
  message: z.string().min(1),
});

export const apiErrorBodySchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    // Forma canónica del campo responsable (BR2.1).
    field: z.string().min(1).optional(),
    // Alias aditivo de compatibilidad con el paquete actual (BR6.3).
    details: z.array(apiErrorDetailSchema).optional(),
  }),
});

export const paginationQuerySchema = z.strictObject({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export type PaginationQueryInput = z.input<typeof paginationQuerySchema>;
export type PaginationQueryOutput = z.output<typeof paginationQuerySchema>;

/**
 * El `handle` es la identidad pública y la clave con la que se entra. Se admite
 * en mayúsculas al escribirlo, pero el servicio lo normaliza a minúsculas antes
 * de guardarlo o buscarlo: `Demo` y `demo` son la misma cuenta (BR1.1).
 */
export const handleSchema = z
  .string()
  .min(3, "debe tener al menos 3 caracteres")
  .max(30, "no puede tener más de 30 caracteres")
  .regex(/^[A-Za-z0-9_]+$/, "solo admite letras, números y guion bajo");

/** La forma normalizada que siempre viaja en una respuesta (BR1.1, NFR5.2). */
export const canonicalHandleSchema = z
  .string()
  .min(3, "debe tener al menos 3 caracteres")
  .max(30, "no puede tener más de 30 caracteres")
  .regex(/^[a-z0-9_]+$/, "solo admite minúsculas, números y guion bajo");

export const displayNameSchema = visibleText(1, 40);

/** Argon2id no tiene el límite de 72 de bcrypt, pero 128 evita abusos. */
export const passwordSchema = visibleText(8, 128);

export const registerBodySchema = z.strictObject({
  handle: handleSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
  consentAccepted: z.literal(true, "debes aceptar el consentimiento para crear la cuenta"),
});

export const loginBodySchema = z.strictObject({
  // Sin reglas de formato en el acceso: no se filtra la política de registro
  // (security-design.md).
  handle: handleSchema,
  password: z.string().min(1, "es obligatoria").max(128),
});

export const refreshBodySchema = z.strictObject({
  refreshToken: z.string().min(20, "no es un refresh token válido").max(512),
});

/**
 * La cuenta pública. Usa `id` como forma canónica y conserva `userId` como
 * alias aditivo; el handle de la respuesta ya va normalizado a minúsculas
 * (BR1.1, BR6.3). Nunca declara contraseña, hash ni evidencia de consentimiento.
 */
export const userViewSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1).optional(),
  handle: canonicalHandleSchema,
  displayName: z.string().min(1),
  bio: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  createdAt: isoTimestampSchema,
});

export const sessionViewSchema = z.object({
  user: userViewSchema,
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
});

/**
 * Un autor tal como lo pinta una tarjeta: `followedByMe` se calcula contra
 * quien mira, así que nunca es un dato guardado (BR4.3).
 */
export const authorViewSchema = z.object({
  authorId: z.string().min(1),
  displayName: z.string().min(1),
  handle: z.string().min(1),
  followedByMe: z.boolean(),
});

export const authorDetailViewSchema = authorViewSchema.extend({
  opinionCount: z.number().int().nonnegative(),
  followingCount: z.number().int().nonnegative(),
});

export const followingListSchema = z.object({
  authorId: z.string().min(1),
  followingCount: z.number().int().nonnegative(),
  following: z.array(authorViewSchema),
});

export const toggleFollowResultSchema = z.object({
  authorId: z.string().min(1),
  followedByMe: z.boolean(),
  followerCount: z.number().int().nonnegative(),
  viewerFollowingCount: z.number().int().nonnegative(),
});

export const workTypeSchema = z.enum(["cancion", "album", "artista"]);

/**
 * La obra tal como viaja en una opinión. `externalId` es texto opaco y público:
 * conserva mayúsculas, ceros a la izquierda y longitud exacta, sin normalizar
 * (BR4.1, NFR5.1).
 */
export const workViewSchema = z.object({
  type: workTypeSchema,
  externalId: z.string().min(1),
  title: z.string().min(1),
  artist: z.string().min(1),
});

/** La valoración va de 0.5 a 5 en pasos de 0.5 (BR4.2). */
export const ratingSchema = z
  .number()
  .min(0.5, "la valoración mínima es 0.5")
  .max(5, "la valoración máxima es 5")
  .refine((value) => Number.isInteger(value * 2), "la valoración va en pasos de 0.5");

/** Cuerpo para publicar o editar una opinión; la obra no se reescribe al editar. */
export const opinionInputSchema = z.strictObject({
  work: workViewSchema.strict(),
  rating: ratingSchema,
  text: visibleText(1, 2000),
});

export const opinionViewSchema = z.object({
  opinionId: z.string().min(1),
  work: workViewSchema,
  // Alias planos de compatibilidad (BR6.3); no sustituyen a `work`.
  workId: z.string().min(1).optional(),
  workTitle: z.string().min(1).optional(),
  workArtist: z.string().min(1).optional(),
  author: authorViewSchema,
  text: z.string().min(1),
  rating: ratingSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  likeCount: z.number().int().nonnegative(),
  commentCount: z.number().int().nonnegative(),
  likedByMe: z.boolean(),
  isOwn: z.boolean(),
});

/** Cuerpo para comentar; la clave de idempotencia protege el doble envío (BR5.1). */
export const commentInputSchema = z.strictObject({
  text: visibleText(1, 1000),
  idempotencyKey: z.string().min(1).optional(),
});

export const commentViewSchema = z.object({
  commentId: z.string().min(1),
  opinionId: z.string().min(1),
  author: authorViewSchema,
  text: z.string().min(1),
  createdAt: isoTimestampSchema,
});

export const likeViewSchema = z.object({
  opinionId: z.string().min(1),
  author: authorViewSchema,
  createdAt: isoTimestampSchema,
});

export const likeListSchema = z.object({
  opinionId: z.string().min(1),
  likeCount: z.number().int().nonnegative(),
  likes: z.array(likeViewSchema),
});

export const toggleLikeResultSchema = z.object({
  opinionId: z.string().min(1),
  likeCount: z.number().int().nonnegative(),
  likedByMe: z.boolean(),
});

/**
 * El estado final de alternar me gusta o seguimiento (CTR-018). Cada respuesta
 * trae solo el subconjunto que le toca; el contrato confirma el estado, no
 * cuántas veces se pulsó (BR5.2).
 */
export const toggleResultSchema = z.object({
  opinionId: z.string().min(1).optional(),
  authorId: z.string().min(1).optional(),
  likeCount: z.number().int().nonnegative().optional(),
  likedByMe: z.boolean().optional(),
  followedByMe: z.boolean().optional(),
  followerCount: z.number().int().nonnegative().optional(),
  viewerFollowingCount: z.number().int().nonnegative().optional(),
});

/** Solo las acciones públicas vigentes; no hay «dejar de seguir» (BR5.3). */
export const activityKindSchema = z.enum([
  "opinion_created",
  "opinion_edited",
  "liked",
  "commented",
  "followed",
]);

export const activityViewSchema = z.object({
  kind: activityKindSchema,
  createdAt: isoTimestampSchema,
  // Solo datos públicos; puede no existir o ser `null` (CTR-020).
  subject: z.record(z.string(), z.unknown()).nullable().optional(),
});

/**
 * Una página genérica reutilizada por opiniones, comentarios, perfiles y
 * actividad (CTR-003). `nextCursor: null` cierra la colección; una lista vacía
 * es una respuesta válida (BR3.2).
 */
export function cursorPageSchema<T extends z.ZodType>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    nextCursor: z.string().nullable(),
  });
}

/**
 * El `handle` en la ruta se valida con la misma regla que al registrarse: un
 * valor que no puede existir se rechaza antes de tocar la base de datos.
 */
export const handleParamsSchema = z.strictObject({ handle: handleSchema });
