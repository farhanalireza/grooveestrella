// Mobile reviews saved before the slider used a five-point scale.
/** @param {{rating?: number, ratingScale?: number, targetType?: string, targetId?: string, createdAt?: string | number}} row */
export function tenPointReview(row) {
  const rating = Number(row.rating) * (row.ratingScale === 10 ? 1 : 2);
  return { ...row, ratingScale: 10, rating: rating > 0 && rating <= 10 ? Math.round(rating * 10) / 10 : 0 };
}
