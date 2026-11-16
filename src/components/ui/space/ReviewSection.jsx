import { useEffect, useState } from 'react'
import apiCall from '../../../utils/apiCall'
import { formatDate } from '../../../utils/format'
import Button from '../form/Button'
import ErrorMessage from '../display/ErrorMessage'
import StarRating from '../display/StarRating'
import TextArea from '../form/TextArea'
import './ReviewSection.css'

// FR-18: the logged-in renter's review of a space (Phase 4.A). Used on the space's page and on a
// completed booking's page.
//   <ReviewSection spaceId={space.id} spaceTitle={space.title} onChange={() => reloadReviews()} />
// One review per renter and space, allowed once they have a completed booking there (no time limit).
// It asks the backend first (GET /spaces/:id/my-review), so a renter who already reviewed sees
// "Your review" with Edit and Delete, never the form again. Shows nothing for someone who can't
// review and hasn't. `onChange` runs after the review is posted, changed or deleted.
export default function ReviewSection({ spaceId, spaceTitle, onChange }) {
  // `spaceId` says which space the answer belongs to; while it differs, nothing is shown.
  const [mine, setMine] = useState({ spaceId: null, review: null, canReview: false })
  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(0) // the form's stars, 0 = none chosen
  const [comment, setComment] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('') // '' | 'save' | 'delete'

  useEffect(() => {
    let outdated = false
    apiCall('get', `/spaces/${spaceId}/my-review`)
      .then((data) => {
        if (!outdated) setMine({ spaceId, review: data.review, canReview: data.canReview })
      })
      .catch(() => {}) // the page works without it; nothing is shown
    return () => {
      outdated = true
    }
  }, [spaceId])

  const review = mine.review
  if (mine.spaceId !== spaceId || (!review && !mine.canReview)) return null

  function edit() {
    setRating(review.rating)
    setComment(review.comment || '')
    setErrors({})
    setError('')
    setEditing(true)
  }

  // POST a new review, or PATCH the one there is.
  async function save(event) {
    event.preventDefault()
    if (!rating) {
      setErrors({ rating: 'Choose 1 to 5 stars.' })
      return
    }
    setBusy('save')
    setErrors({})
    setError('')
    try {
      const data = await apiCall(review ? 'patch' : 'post', `/spaces/${spaceId}/review`, { rating, comment: comment.trim() })
      setMine({ ...mine, review: data.review })
      setEditing(false)
      if (onChange) onChange()
    } catch (err) {
      setErrors(err.fields)
      if (Object.keys(err.fields).length === 0) setError(err.message)
    }
    setBusy('')
  }

  async function remove() {
    if (!window.confirm('Delete your review? You can write a new one later.')) return
    setBusy('delete')
    setError('')
    try {
      await apiCall('delete', `/spaces/${spaceId}/review`)
      setMine({ ...mine, review: null })
      setRating(0)
      setComment('')
      if (onChange) onChange()
    } catch (err) {
      setError(err.message)
    }
    setBusy('')
  }

  const showForm = editing || !review

  return (
    <section className="card section" aria-label="Your review">
      <h2 className="section-title">{review && !editing ? 'Your review' : 'Review this space'}</h2>

      {showForm ? (
        <form className="review-form" onSubmit={save} noValidate>
          {!review && <p className="hint">How was {spaceTitle}? Your review is public, on the space's page.</p>}
          <StarRating value={rating} onChange={setRating} error={errors.rating} />
          <TextArea
            label="Comment (optional)"
            name="comment"
            rows={4}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            error={errors.comment}
            hint={`${comment.length} / 1,000`}
          />
          <div className="review-buttons">
            <Button type="submit" loading={busy === 'save'}>{review ? 'Save changes' : 'Post review'}</Button>
            {editing && <Button variant="ghost" onClick={() => setEditing(false)} disabled={Boolean(busy)}>Back</Button>}
          </div>
        </form>
      ) : (
        <ReviewShown review={review}>
          <div className="review-buttons">
            <Button variant="secondary" size="sm" onClick={edit} disabled={Boolean(busy)}>Edit</Button>
            <Button variant="ghost" size="sm" onClick={remove} loading={busy === 'delete'}>Delete</Button>
          </div>
        </ReviewShown>
      )}
      <ErrorMessage message={error} />
    </section>
  )
}

// A review shown read only: the stars, the comment and the date ("· edited" after a change).
// Also used on the owner's side of a booking page, for the renter's review.
//   <ReviewShown review={booking.review} />
export function ReviewShown({ review, children }) {
  return (
    <div className="review-shown">
      <span className="review-stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
        {'★'.repeat(review.rating)}
        <span>{'★'.repeat(5 - review.rating)}</span>
      </span>
      {review.comment && <p className="review-comment">{review.comment}</p>}
      <span className="hint">
        {formatDate(review.createdAt)}
        {review.updatedAt && review.updatedAt !== review.createdAt && ' · edited'}
      </span>
      {children}
    </div>
  )
}
