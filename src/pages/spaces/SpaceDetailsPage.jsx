import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { formatDate, formatMonthYear, formatPrice } from '../../utils/format'
import AvailabilityCalendar from '../../components/ui/space/AvailabilityCalendar'
import BookingPanel from '../../components/ui/space/BookingPanel'
import MessageButton from '../../components/ui/space/MessageButton'
import Avatar from '../../components/ui/display/Avatar'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Icon from '../../components/ui/display/Icon'
import MapPicker from '../../components/ui/map/MapPicker'
import PhotoGallery from '../../components/ui/space/PhotoGallery'
import ReviewSection from '../../components/ui/space/ReviewSection'
import ReportButton from '../../components/ui/form/ReportButton'
import Spinner from '../../components/ui/display/Spinner'
import StarRating from '../../components/ui/display/StarRating'
import './SpaceDetailsPage.css'

const REVIEWS_PAGE = 10

// FR-07 / FR-11: everything a renter needs to decide on a space. Public, no login needed.
// Left: photos, details, amenities, rules, the hour-by-hour calendar, the location, the owner and the reviews.
// Right (under the photos on phones): the price box with the booking panel (Phase 3.A)
// and "Message the owner" (Phase 3.C).
export default function SpaceDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useContext(AuthContext)
  // `id` says which space the answer belongs to; while it differs, the page is loading.
  const [page, setPage] = useState({ id: null, space: null, error: null })
  const [reviews, setReviews] = useState({ id: null, items: [], total: 0 }) // `id`: as for the page
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [reviewsError, setReviewsError] = useState('')
  const [reloadReviews, setReloadReviews] = useState(0) // bumped after the renter's own review changes

  useEffect(() => {
    let outdated = false
    apiCall('get', `/spaces/${id}`)
      .then((data) => {
        if (!outdated) setPage({ id, space: data.space, error: null })
      })
      .catch((err) => {
        if (!outdated) setPage({ id, space: null, error: err })
      })
    return () => {
      outdated = true
    }
  }, [id])

  useEffect(() => {
    let outdated = false
    apiCall('get', `/spaces/${id}/reviews`, null, { page: 1, limit: REVIEWS_PAGE })
      .then((data) => {
        if (!outdated) setReviews({ id, items: data.items, total: data.total })
      })
      .catch(() => {}) // the page works without reviews; the space's own answer shows real errors
    return () => {
      outdated = true
    }
  }, [id, reloadReviews])

  async function loadMoreReviews() {
    setReviewsLoading(true)
    setReviewsError('')
    try {
      const nextPage = Math.floor(reviews.items.length / REVIEWS_PAGE) + 1
      const data = await apiCall('get', `/spaces/${id}/reviews`, null, { page: nextPage, limit: REVIEWS_PAGE })
      setReviews({ ...reviews, items: [...reviews.items, ...data.items], total: data.total })
    } catch (err) {
      setReviewsError(err.message)
    } finally {
      setReviewsLoading(false)
    }
  }

  // Back to the search with its filters when the person came from there, else to the home page.
  function goBack() {
    if (window.history.state && window.history.state.idx > 0) navigate(-1)
    else navigate('/')
  }

  if (page.id !== id) return <Spinner />

  if (page.error) {
    const notFound = page.error.status === 404 || page.error.status === 400
    return (
      <div className="page page-narrow">
        {notFound ? (
          <div className="card section" style={{ alignItems: 'flex-start' }}>
            <h1 className="page-title">This space isn't available</h1>
            <p className="hint" style={{ fontSize: 15 }}>
              It may have been paused or removed by its owner, or the link is wrong.
            </p>
            <Link to="/" className="btn btn-primary">Find another space</Link>
          </div>
        ) : (
          <ErrorMessage message={page.error.message} />
        )}
      </div>
    )
  }

  const space = page.space
  // Never show the reviews of the space opened before this one.
  const shownReviews = reviews.id === id ? reviews : { items: [], total: 0 }
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${space.lat},${space.lng}`

  return (
    <div className="page space-details">
      <button type="button" className="btn btn-ghost back-link space-back" onClick={goBack}>
        <Icon name="chevronLeft" size={16} />
        Back to search
      </button>

      <header className="space-details-header">
        <h1 className="page-title">{space.title}</h1>
        <div className="space-details-meta">
          <StarRating rating={space.avgRating} count={space.reviewCount} />
          <span>{space.categoryName}</span>
          <span>{space.city}</span>
        </div>
      </header>

      <div className="space-details-layout">
        <div className="space-details-main">
          <PhotoGallery key={space.id} photos={space.photos} title={space.title} />

          <section className="card section">
            <h2 className="section-title">About this space</h2>
            <div className="space-facts">
              <span><Icon name="users" size={18} /> Up to {space.capacity} {space.capacity === 1 ? 'person' : 'people'}</span>
              {space.areaM2 && <span><Icon name="logo" size={18} /> {space.areaM2} m²</span>}
              <span><Icon name="clock" size={18} /> {bookingLength(space)}</span>
            </div>
            {space.description && <p className="space-text">{space.description}</p>}
          </section>

          {(space.amenities.length > 0 || space.extraFeatures.length > 0) && (
            <section className="card section">
              <h2 className="section-title">Amenities</h2>
              <ul className="space-amenities">
                {space.amenities.map((amenity) => (
                  <li key={amenity.id}><Icon name="check" size={18} color="#1b6139" /> {amenity.name}</li>
                ))}
                {space.extraFeatures.map((feature) => (
                  <li key={feature}><Icon name="check" size={18} color="#1b6139" /> {feature}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="card section">
            <h2 className="section-title">Rules for booking</h2>
            <ul className="space-rules">
              <li>{bookingLength(space)} per booking.</li>
              <li>{noticeText(space.advanceNoticeHours)}</li>
              {space.bufferMinutes > 0 && (
                <li>The owner keeps {space.bufferMinutes} minutes free after each booking to get the room ready.</li>
              )}
            </ul>
            {space.houseRules && (
              <>
                <h3 className="space-subtitle">House rules</h3>
                <p className="space-text">{space.houseRules}</p>
              </>
            )}
          </section>

          <section className="card section">
            <h2 className="section-title">Availability</h2>
            <AvailabilityCalendar spaceId={space.id} />
          </section>

          <section className="card section">
            <h2 className="section-title">Location</h2>
            <MapPicker lat={space.lat} lng={space.lng} readOnly />
            <dl className="space-location">
              {space.landmark && (
                <>
                  <dt>Landmark</dt>
                  <dd>{space.landmark}</dd>
                </>
              )}
              {space.addressText && (
                <>
                  <dt>Address</dt>
                  <dd>{space.addressText}, {space.city}</dd>
                </>
              )}
            </dl>
            <a href={googleMapsUrl} target="_blank" rel="noreferrer" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}>
              <Icon name="map" size={18} />
              Open in Google Maps
            </a>
          </section>

          <section className="card section">
            <h2 className="section-title">Your host</h2>
            <div className="space-owner">
              <Avatar user={space.owner} size={56} />
              <div className="space-owner-text">
                <strong>{space.owner.fullName}</strong>
                <span className="hint">Member since {formatMonthYear(space.owner.memberSince)}</span>
              </div>
              <Link to={`/users/${space.owner.id}`} className="btn btn-secondary btn-sm">View profile</Link>
            </div>
            {(!user || user.id !== space.owner.id) && <ReportButton targetType="space" targetId={space.id} label="Report this space" />}
          </section>

          {/* Phase 4.A: a renter with a completed booking here writes, edits or deletes their review. */}
          {user && user.id !== space.owner.id && (
            <ReviewSection spaceId={space.id} spaceTitle={space.title} onChange={() => setReloadReviews((n) => n + 1)} />
          )}

          <section className="card section">
            <h2 className="section-title">
              Reviews {shownReviews.total > 0 && <span className="space-review-count">({shownReviews.total})</span>}
            </h2>
            {shownReviews.total === 0 ? (
              <p className="hint" style={{ fontSize: 15 }}>No reviews yet. Renters can review a space after their booking.</p>
            ) : (
              <ul className="space-reviews">
                {shownReviews.items.map((review) => (
                  <li key={review.id}>
                    <div className="space-review-head">
                      <Avatar user={{ fullName: review.renterName, profilePhotoUrl: review.renterPhoto }} size={36} />
                      <div>
                        <strong>{review.renterName}</strong>
                        <span className="hint">{formatDate(review.createdAt)}</span>
                      </div>
                      <span className="space-review-stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
                        {'★'.repeat(review.rating)}
                        <span>{'★'.repeat(5 - review.rating)}</span>
                      </span>
                    </div>
                    {review.comment && <p className="space-text">{review.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
            {shownReviews.items.length < shownReviews.total && (
              <Button variant="secondary" onClick={loadMoreReviews} loading={reviewsLoading} style={{ alignSelf: 'flex-start' }}>
                Show more reviews
              </Button>
            )}
            <ErrorMessage message={reviewsError} />
          </section>
        </div>

        <aside className="card space-price-box" aria-label="Price">
          <p className="space-price">
            {formatPrice(space.hourlyPriceIqd)} <span>/ hour</span>
          </p>
          <dl className="space-price-list">
            <dt>Deposit</dt>
            <dd>{space.securityDepositIqd ? formatPrice(space.securityDepositIqd) : 'No deposit'}</dd>
            <dt>Payment</dt>
            <dd>In cash, at the {space.paymentTiming === 'end' ? 'end' : 'start'} of the booking</dd>
            <dt>Length</dt>
            <dd>{bookingLength(space)}</dd>
          </dl>
          <BookingPanel space={space} />
          <MessageButton spaceId={space.id} ownerId={space.owner.id} fullWidth />
        </aside>
      </div>
    </div>
  )
}

// "1 to 8 hours" / "Exactly 2 hours"
function bookingLength(space) {
  if (space.minHours === space.maxHours) return `Exactly ${space.minHours} ${space.minHours === 1 ? 'hour' : 'hours'}`
  return `${space.minHours} to ${space.maxHours} hours`
}

function noticeText(hours) {
  if (!hours) return 'You can book right up to the start time.'
  return `Book at least ${hours} ${hours === 1 ? 'hour' : 'hours'} before the start.`
}
