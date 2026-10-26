import { useContext, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { onSocket } from '../../utils/socket'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatPrice, formatTime, formatTimeRange } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Icon from '../../components/ui/display/Icon'
import Spinner from '../../components/ui/display/Spinner'
import StatusBadge from '../../components/ui/display/StatusBadge'
import './BookingsPage.css'

const PAGE_SIZE = 20
const TABS = [
  ['requests', 'Requests'],
  ['upcoming', 'Upcoming'],
  ['active', 'Active'],
  ['past', 'Past'],
]
// What an empty tab says, for each side.
const EMPTY = {
  renter: {
    requests: "You have no requests waiting for an owner's answer.",
    upcoming: 'No upcoming bookings. Find a space and book it.',
    active: 'Nothing is happening right now.',
    past: 'Your finished, declined and cancelled bookings will show here.',
  },
  owner: {
    requests: 'No requests are waiting for your answer.',
    upcoming: 'No upcoming bookings of your spaces.',
    active: 'Nothing is happening in your spaces right now.',
    past: 'Finished, declined and cancelled bookings of your spaces will show here.',
  },
}

// FR-13: the user's bookings, by tab. Owners also get a switch between the bookings of their spaces
// (their default, your choice) and the bookings they made. The side and the tab live in the URL
// (?as=renter&tab=past), so a refresh or the back button keeps them.
export default function BookingsPage() {
  const { user } = useContext(AuthContext)
  const [searchParams, setSearchParams] = useSearchParams()
  const isOwner = user.role === 'owner'
  const as = isOwner && searchParams.get('as') !== 'renter' ? 'owner' : 'renter'
  const tab = TABS.some(([key]) => key === searchParams.get('tab')) ? searchParams.get('tab') : 'upcoming'

  // `key` says which side and tab the list belongs to; while it differs, it is loading.
  const key = `${as}/${tab}`
  const [list, setList] = useState({ key: null, items: [], total: 0, page: 1, error: '' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState('')
  const [refresh, setRefresh] = useState(0) // bumped by a live 'booking:updated'

  useEffect(() => {
    let outdated = false
    const [side, which] = key.split('/')
    apiCall('get', '/bookings', null, { as: side, tab: which, page: 1, limit: PAGE_SIZE })
      .then((data) => {
        if (!outdated) setList({ key, items: data.items, total: data.total, page: 1, error: '' })
      })
      .catch((err) => {
        if (!outdated) setList({ key, items: [], total: 0, page: 1, error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [key, refresh])

  // Live (Phase 3.D): a booking changed (a new request, an answer, a check-out…), so load the
  // tab again quietly; the list stays on screen meanwhile.
  useEffect(() => onSocket('booking:updated', () => setRefresh((n) => n + 1)), [])

  async function loadMore() {
    setLoadingMore(true)
    setMoreError('')
    try {
      const nextPage = list.page + 1
      const data = await apiCall('get', '/bookings', null, { as, tab, page: nextPage, limit: PAGE_SIZE })
      setList({ ...list, items: [...list.items, ...data.items], total: data.total, page: nextPage })
    } catch (err) {
      setMoreError(err.message)
    } finally {
      setLoadingMore(false)
    }
  }

  function show(changes) {
    const next = { as, tab, ...changes }
    // The owner side is the owners' default, so only "Bookings I made" needs ?as=renter.
    setSearchParams(isOwner && next.as === 'renter' ? { as: 'renter', tab: next.tab } : { tab: next.tab })
  }

  const loading = list.key !== key

  return (
    <div className="page page-narrow">
      <h1 className="page-title">My bookings</h1>

      {isOwner && (
        <div className="bookings-sides" role="group" aria-label="Whose bookings">
          <button type="button" aria-pressed={as === 'owner'} onClick={() => show({ as: 'owner' })}>
            Bookings of my spaces
          </button>
          <button type="button" aria-pressed={as === 'renter'} onClick={() => show({ as: 'renter' })}>
            Bookings I made
          </button>
        </div>
      )}

      <nav className="bookings-tabs" aria-label="Booking tabs">
        {TABS.map(([value, label]) => (
          <button key={value} type="button" aria-current={tab === value ? 'page' : undefined} onClick={() => show({ tab: value })}>
            {label}
          </button>
        ))}
      </nav>

      <ErrorMessage message={loading ? '' : list.error} />
      {loading && <Spinner />}

      {!loading && !list.error && list.total === 0 && (
        <div className="card section" style={{ alignItems: 'flex-start' }}>
          <p className="hint" style={{ fontSize: 15 }}>{EMPTY[as][tab]}</p>
          {as === 'renter' && tab === 'upcoming' && <Link to="/" className="btn btn-primary">Find a space</Link>}
        </div>
      )}

      {!loading && (
        <ul className="bookings-list">
          {list.items.map((booking) => (
            <li key={booking.id}>
              <BookingRow booking={booking} as={as} />
            </li>
          ))}
        </ul>
      )}

      {!loading && list.items.length < list.total && (
        <div className="bookings-more">
          <p className="hint">Showing {list.items.length} of {list.total}</p>
          <Button variant="secondary" onClick={loadMore} loading={loadingMore}>Show more bookings</Button>
          <ErrorMessage message={moreError} />
        </div>
      )}
    </div>
  )
}

// One booking in the list; the whole card opens its details.
function BookingRow({ booking, as }) {
  return (
    <Link to={`/bookings/${booking.id}`} className="card booking-row">
      <div className="booking-row-photo">
        {booking.space.coverPhotoUrl ? <img src={assetUrl(booking.space.coverPhotoUrl)} alt="" /> : <Icon name="image" size={28} />}
      </div>
      <div className="booking-row-body">
        <div className="booking-row-head">
          <strong className="booking-row-title">{booking.space.title}</strong>
          <StatusBadge status={booking.status} label={booking.status === 'pending' && as === 'owner' ? 'Needs your answer' : undefined} />
        </div>
        <span>
          {formatDate(booking.startAt)}, {formatTimeRange(booking.startAt, booking.endAt)} · {booking.hours} {booking.hours === 1 ? 'hour' : 'hours'}
        </span>
        <span className="hint">
          {as === 'owner' ? `Booked by ${booking.otherPerson.fullName}` : `Hosted by ${booking.otherPerson.fullName}`}
          {' · '}
          {booking.attendees} {booking.attendees === 1 ? 'person' : 'people'} · {formatPrice(booking.totalPriceIqd)}
        </span>
        {booking.status === 'pending' && (
          <span className="booking-row-expiry">
            <Icon name="clock" size={15} />
            {as === 'owner' ? 'Answer by' : 'The owner has until'} {formatDate(booking.expiresAt)}, {formatTime(booking.expiresAt)}
          </span>
        )}
      </div>
    </Link>
  )
}
