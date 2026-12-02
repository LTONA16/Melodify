/**
 * La media de las valoraciones de una obra, conservando precisión de `0.5`
 * (BR3.7). Vive aparte de las pantallas para que el detalle de obra y el de
 * opinión redondeen igual.
 */
export function averageRating(ratings: readonly number[]): number {
  if (ratings.length === 0) {
    return 0;
  }

  const total = ratings.reduce((sum, rating) => sum + rating, 0);
  return Math.round((total / ratings.length) * 2) / 2;
}
