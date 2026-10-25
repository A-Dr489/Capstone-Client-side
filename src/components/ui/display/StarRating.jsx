// A space's average rating: "★ 4.6 (12)", or "New" before its first review.
//   <StarRating rating={space.avgRating} count={space.reviewCount} />
// Display only for now; Sprint 4 adds a mode for choosing stars in the review form.
export default function StarRating({ rating, count }) {
  if (!count) {
    return <span className="badge badge-blue">New</span>
  }

  return (
    <span
      role="img"
      aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${count} ${count === 1 ? 'review' : 'reviews'}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}
    >
      <span aria-hidden="true" style={{ color: '#e0a100' }}>★</span>
      <span aria-hidden="true">{rating.toFixed(1)}</span>
      <span aria-hidden="true" style={{ fontWeight: 500, color: 'var(--muted)' }}>({count})</span>
    </span>
  )
}
