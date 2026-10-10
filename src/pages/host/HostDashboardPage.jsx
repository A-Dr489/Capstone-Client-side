import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatPrice, formatShortDate, formatTime } from '../../utils/format'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import './HostDashboardPage.css'

// The ID prompt for each owner-ID status. Nothing is shown once the ID is verified.
const idPrompts = {
  none: {
    icon: 'shield',
    text: 'Verify your identity to submit a space. You can start a draft now; an admin checks your ID before your first space is submitted.',
    link: 'Verify my ID',
  },
  pending: {
    icon: 'clock',
    text: 'Your ID is being reviewed. You can keep working on drafts and submit them once it is approved.',
    link: 'View status',
  },
  rejected: {
    icon: 'alert',
    text: 'Your ID was not approved. Upload it again to submit your spaces.',
    link: 'See why and upload again',
  },
}

// The sentence under each card, by status.
function statusText(space) {
  switch (space.status) {
    case 'draft':
      return 'Add photos, a map pin and a price to submit it.'
    case 'awaiting_visit':
      return 'Book a verification visit so we can publish it.'
    case 'visit_scheduled':
      if (!space.visit) return 'Your verification visit is booked.'
      return `Visit ${formatShortDate(space.visit.startsAt)}, ${formatTime(space.visit.startsAt)} · ${
        space.visit.mode === 'video' ? 'Video call' : 'In person'
      }`
    case 'published':
      return `Live since ${formatDate(space.publishedAt)}. Renters can find and request it.`
    case 'paused':
      return "Paused. Renters can't find it until you turn it back on."
    case 'rejected':
      return `Admin note: "${space.rejectionReason}"`
    default:
      return ''
  }
}

// FR-05: the host's spaces as cards, each with its status and next actions, plus the ID prompt.
export default function HostDashboardPage() {
  const { user, setUser } = useContext(AuthContext)
  const [spaces, setSpaces] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null) // the card whose button is working

  useEffect(() => {
    apiCall('get', '/spaces/mine', null, { limit: 100 })
      .then((data) => setSpaces(data.items))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))

    // The user's role or ID status may have changed since login (e.g. an admin approved their
    // first visit, which makes them an owner), so ask again. Until notifications arrive in
    // Sprint 3, this is how the navbar learns about it.
    apiCall('get', '/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => {}) // keep the user we have; a real logout shows up on the next request
  }, [setUser])

  // Pause / unpause: the answer is the updated space, so only its status changes on the card.
  async function changePause(space, action) {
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

  async function deleteSpace(space) {
    if (!window.confirm(`Delete "${space.title}"? This can't be undone.`)) return
    setError('')
    setBusyId(space.id)
    try {
      await apiCall('delete', `/spaces/${space.id}`)
      setSpaces(spaces.filter((s) => s.id !== space.id))
    } catch (err) {
      setError(err.message)
    }
    setBusyId(null)
  }

  const prompt = idPrompts[user.identityStatus]

  return (
    <div className="page">
      <div className="host-header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1 className="page-title">Your spaces</h1>
          <p className="hint" style={{ fontSize: 15 }}>Every new space is visited by our team before it goes live.</p>
        </div>
        <Link to="/host/spaces/new" className="btn btn-primary">
          <Icon name="plus" size={18} strokeWidth={2.5} /> Add a new space
        </Link>
      </div>

      {prompt && (
        <div className="info-box" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Icon name={prompt.icon} size={22} color="var(--navy)" />
          <p style={{ flex: '1 1 300px' }}>{prompt.text}</p>
          <Link to="/host/verify-id" className="btn btn-primary btn-sm">{prompt.link}</Link>
        </div>
      )}

      <ErrorMessage message={error} />

      {loading && <Spinner />}

      {!loading && !error && spaces.length === 0 && (
        <div className="card section" style={{ alignItems: 'flex-start' }}>
          <h2 className="section-title">You haven't listed a space yet</h2>
          <p className="hint" style={{ fontSize: 15 }}>
            Start with a title. You can fill in the rest, add photos and submit it whenever you're ready.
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
                <p className={space.status === 'rejected' ? 'host-card-status host-card-status-rejected' : 'host-card-status'}>
                  {statusText(space)}
                </p>

                <div className="host-card-actions">
                  {space.status === 'draft' && (
                    <>
                      <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-secondary btn-sm">Continue editing</Link>
                      <Button variant="secondary" size="sm" onClick={() => deleteSpace(space)} disabled={busy}>Delete</Button>
                    </>
                  )}
                  {space.status === 'awaiting_visit' && (
                    <>
                      <Link to={`/host/spaces/${space.id}/visit`} className="btn btn-primary btn-sm">Book visit</Link>
                      <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-secondary btn-sm">Edit</Link>
                    </>
                  )}
                  {space.status === 'visit_scheduled' && (
                    <>
                      <Link to={`/host/spaces/${space.id}/visit`} className="btn btn-secondary btn-sm">View visit</Link>
                      <Link to={`/host/spaces/${space.id}/availability`} className="btn btn-secondary btn-sm">Availability</Link>
                    </>
                  )}
                  {(space.status === 'published' || space.status === 'paused') && (
                    <>
                      <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-secondary btn-sm">Edit</Link>
                      <Link to={`/host/spaces/${space.id}/availability`} className="btn btn-secondary btn-sm">Availability</Link>
                      {space.status === 'published' ? (
                        <Button variant="secondary" size="sm" onClick={() => changePause(space, 'pause')} loading={busy}>Pause</Button>
                      ) : (
                        <Button variant="secondary" size="sm" onClick={() => changePause(space, 'unpause')} loading={busy}>Turn on</Button>
                      )}
                    </>
                  )}
                  {space.status === 'rejected' && (
                    <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-primary btn-sm">Fix and resubmit</Link>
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
