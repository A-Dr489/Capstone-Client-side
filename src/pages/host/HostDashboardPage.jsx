import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatPrice } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Icon from '../../components/ui/display/Icon'
import Spinner from '../../components/ui/display/Spinner'
import StatusBadge from '../../components/ui/display/StatusBadge'
import './HostDashboardPage.css'

// The sentence under each card, by status.
function statusText(space) {
  switch (space.status) {
    case 'draft':
      return 'Not public yet. Add photos, a map pin and a price, then publish it.'
    case 'published':
      return `Live since ${formatDate(space.publishedAt)}. Renters can find and request it.`
    case 'paused':
      return "Paused. Renters can't find it until you turn it back on."
    case 'deleting':
      return 'Will be deleted after its last booking. Renters can no longer find or book it.'
    case 'removed':
      return `Removed by RoomBnB${space.removedReason ? `: “${space.removedReason}”` : '.'} It can't be published again.`
    default:
      return ''
  }
}

// FR-05: the host's spaces as cards, each with its status and next actions.
export default function HostDashboardPage() {
  const { setUser } = useContext(AuthContext)
  const [spaces, setSpaces] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null) // the card whose button is working
  const [upcoming, setUpcoming] = useState({}) // space id -> its bookings still to come (Phase 4.C)

  useEffect(() => {
    apiCall('get', '/spaces/mine', null, { limit: 100 })
      .then((data) => setSpaces(data.items))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))

    // Phase 4.C: how many confirmed or happening bookings each space still has, for the pause
    // warning and to allow Delete. (The backend also refuses a delete with bookings to come.)
    Promise.all(['upcoming', 'active'].map((tab) => apiCall('get', '/bookings', null, { as: 'owner', tab, page: 1, limit: 100 })))
      .then((lists) => {
        const counts = {}
        lists.flatMap((l) => l.items).forEach((b) => (counts[b.space.id] = (counts[b.space.id] || 0) + 1))
        setUpcoming(counts)
      })
      .catch(() => {}) // without it, pausing asks nothing and the backend still guards the delete

    // The user's role may have changed since login (publishing the first space makes them an
    // owner), so ask again. This is how the navbar learns to say "Host dashboard".
    apiCall('get', '/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => {}) // keep the user we have; a real logout shows up on the next request
  }, [setUser])

  // Pause / unpause: the answer is the updated space, so only its status changes on the card.
  async function changePause(space, action) {
    // Pausing doesn't cancel confirmed bookings, so say so first (your choice, Phase 4.C).
    const count = upcoming[space.id] || 0
    if (action === 'pause' && count > 0) {
      const many = count === 1 ? '1 upcoming booking' : `${count} upcoming bookings`
      if (!window.confirm(`You have ${many} for this space. Pausing doesn't cancel ${count === 1 ? 'it' : 'them'}: those renters still come. Waiting requests are declined. Pause it?`)) return
    }
    setError('')
    setBusyId(space.id)
    try {
      const data = await apiCall('post', `/spaces/${space.id}/${action}`)
      setSpaces(spaces.map((s) => (s.id === space.id ? { ...s, status: data.space.status } : s)))
    } catch (err) {
      setError(err.message)
    }
    setBusyId(null)
  }

  // Drafts, and paused spaces with no bookings to come (Phase 4.C, your rule), have a Delete button.
  // The backend answers { status: 'deleted' } (gone at once), or, from an older rule, { status:
  // 'deleting' } (deleted after its last booking), which the card still shows.
  async function deleteSpace(space) {
    if (!window.confirm(`Delete "${space.title}"? This can't be undone.`)) return
    setError('')
    setBusyId(space.id)
    try {
      const data = await apiCall('delete', `/spaces/${space.id}`)
      setSpaces(data.status === 'deleting'
        ? spaces.map((s) => (s.id === space.id ? { ...s, status: 'deleting' } : s))
        : spaces.filter((s) => s.id !== space.id))
    } catch (err) {
      setError(err.message)
    }
    setBusyId(null)
  }

  return (
    <div className="page">
      <div className="host-header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1 className="page-title">Your spaces</h1>
          <p className="hint" style={{ fontSize: 15 }}>A space goes live as soon as you publish it.</p>
        </div>
        <Link to="/host/spaces/new" className="btn btn-primary">
          <Icon name="plus" size={18} strokeWidth={2.5} /> Add a new space
        </Link>
      </div>

      <ErrorMessage message={error} />

      {loading && <Spinner />}

      {!loading && !error && spaces.length === 0 && (
        <div className="card section" style={{ alignItems: 'flex-start' }}>
          <h2 className="section-title">You haven't listed a space yet</h2>
          <p className="hint" style={{ fontSize: 15 }}>
            Start with a title. You can fill in the rest, add photos and publish it whenever you're ready.
          </p>
        </div>
      )}

      <div className="host-grid">
        {spaces.map((space) => {
          const busy = busyId === space.id
          return (
            <article key={space.id} className="card host-card">
              <div className="host-card-photo">
                {space.coverPhotoUrl ? <img src={assetUrl(space.coverPhotoUrl)} alt="" /> : <Icon name="image" size={36} />}
                <span className="host-card-badge"><StatusBadge status={space.status} /></span>
              </div>
              <div className="host-card-body">
                <h2 className="host-card-title">{space.title}</h2>
                <p className="hint" style={{ fontSize: 14 }}>
                  {[space.categoryName, space.capacity ? `up to ${space.capacity} people` : 'capacity not set', space.city]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="host-card-price">
                  {space.hourlyPriceIqd ? (
                    <>
                      {formatPrice(space.hourlyPriceIqd)} <span>/ hour</span>
                    </>
                  ) : (
                    <span>No price yet</span>
                  )}
                </p>
                <p className="host-card-status">{statusText(space)}</p>

                <div className="host-card-actions">
                  {space.status === 'draft' && (
                    <>
                      <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-primary btn-sm">Continue editing</Link>
                      <Link to={`/host/spaces/${space.id}/availability`} className="btn btn-secondary btn-sm">Availability</Link>
                      <Button variant="secondary" size="sm" onClick={() => deleteSpace(space)} disabled={busy}>Delete</Button>
                    </>
                  )}
                  {(space.status === 'published' || space.status === 'paused') && (
                    <>
                      {/* The public page, as renters see it (only a published space has one) */}
                      {space.status === 'published' && (
                        <Link to={`/spaces/${space.id}`} className="btn btn-secondary btn-sm">View page</Link>
                      )}
                      <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-secondary btn-sm">Edit</Link>
                      <Link to={`/host/spaces/${space.id}/availability`} className="btn btn-secondary btn-sm">Availability</Link>
                      {space.status === 'published' ? (
                        <Button variant="secondary" size="sm" onClick={() => changePause(space, 'pause')} loading={busy}>Pause</Button>
                      ) : (
                        <Button variant="secondary" size="sm" onClick={() => changePause(space, 'unpause')} loading={busy}>Turn on</Button>
                      )}
                      {space.status === 'paused' && (
                        <Button variant="secondary" size="sm" onClick={() => deleteSpace(space)} disabled={busy || upcoming[space.id] > 0}>Delete</Button>
                      )}
                    </>
                  )}
                  {space.status === 'paused' && upcoming[space.id] > 0 && (
                    <p className="hint" style={{ flexBasis: '100%' }}>Cancel or finish its upcoming bookings first to delete it.</p>
                  )}
                  {/* A space being deleted can't be edited any more (the backend answers 409); its bookings still run. */}
                  {space.status === 'deleting' && (
                    <Link to="/bookings" className="btn btn-secondary btn-sm">Its bookings</Link>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
