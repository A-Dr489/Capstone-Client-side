import './StarRating.css'

// Stars, in two modes.
// A space's average rating: "★ 4.6 (12)", or "New" before its first review.
//   <StarRating rating={space.avgRating} count={space.reviewCount} />
// Choosing stars in the review form (Phase 4.A): five radio buttons, 0 = none chosen yet.
//   <StarRating value={rating} onChange={setRating} error={errors.rating} />
export default function StarRating({ rating, count, value, onChange, error }) {
  if (onChange) return <StarPicker value={value} onChange={onChange} error={error} />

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

// Radio buttons (so the keyboard works: Tab to them, arrow keys to change), drawn as stars.
function StarPicker({ value, onChange, error }) {
  return (
    <fieldset className="star-picker">
      <legend className="label">Your rating</legend>
      <div className="star-picker-stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= value ? 'star-picker-star star-picker-on' : 'star-picker-star'}>
            <input
              type="radio"
              name="rating"
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
            />
            <span aria-hidden="true">★</span>
          </label>
        ))}
      </div>
      {error && <span className="field-error">{error}</span>}
    </fieldset>
  )
}
