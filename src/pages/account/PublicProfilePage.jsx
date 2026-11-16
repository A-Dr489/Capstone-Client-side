import { useContext, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { formatMonthYear } from '../../utils/format'
import Avatar from '../../components/ui/display/Avatar'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Spinner from '../../components/ui/display/Spinner'
import SpaceCard from '../../components/ui/space/SpaceCard'
import ReportButton from '../../components/ui/form/ReportButton'
import './PublicProfilePage.css'

// FR-02: what anyone can see about a user, opened from "View profile" on a space's page.
// Only public facts: photo, name, member since, late cancellations (RK-06) and the published spaces.
// Never the email, the phone or the ID status.
export default function PublicProfilePage() {
  const { id } = useParams()
  const { user: me } = useContext(AuthContext) // for the Report button (not on your own profile)
  // `id` says which user the answers belong to; while it differs, the page is loading.
  const [profile, setProfile] = useState({ id: null, user: null, error: null })
  const [spaces, setSpaces] = useState({ id: null, items: [], error: '' })

  useEffect(() => {
    let outdated = false
    apiCall('get', `/users/${id}`)
      .then((data) => {
        if (!outdated) setProfile({ id, user: data.user, error: null })
      })
      .catch((err) => {
        if (!outdated) setProfile({ id, user: null, error: err })
      })
    apiCall('get', `/users/${id}/spaces`, null, { limit: 100 })
      .then((data) => {
        if (!outdated) setSpaces({ id, items: data.items, error: '' })
      })
      .catch((err) => {
        if (!outdated) setSpaces({ id, items: [], error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [id])

  if (profile.id !== id) return <Spinner />

  if (profile.error) {
    const notFound = profile.error.status === 404 || profile.error.status === 400
    return (
      <div className="page page-narrow">
        {notFound ? (
          <div className="card section" style={{ alignItems: 'flex-start' }}>
            <h1 className="page-title">This profile isn't available</h1>
            <p className="hint" style={{ fontSize: 15 }}>The account may have been closed, or the link is wrong.</p>
            <Link to="/" className="btn btn-primary">Find a space</Link>
          </div>
        ) : (
          <ErrorMessage message={profile.error.message} />
        )}
      </div>
    )
  }

  const user = profile.user
  const firstName = user.fullName.split(' ')[0]
  const spacesLoading = spaces.id !== id

  return (
    <div className="page">
      <header className="card public-profile">
        <Avatar user={user} size={96} />
        <div className="public-profile-text">
          <h1 className="page-title">{user.fullName}</h1>
          <p className="hint" style={{ fontSize: 15 }}>Member since {formatMonthYear(user.memberSince)}</p>
          <div className="public-profile-facts">
            {user.isOwner && <span className="badge badge-blue">Hosts spaces on RoomBnB</span>}
            {user.lateCancellations > 0 && (
              <span className="badge badge-amber">
                {user.lateCancellations} late {user.lateCancellations === 1 ? 'cancellation' : 'cancellations'}
              </span>
            )}
          </div>
          {(!me || me.id !== user.id) && <ReportButton targetType="user" targetId={user.id} label="Report this profile" />}
        </div>
      </header>

      <section className="public-profile-spaces" aria-label={`${firstName}'s spaces`}>
        <h2 className="section-title">
          {firstName}'s spaces {!spacesLoading && spaces.items.length > 0 && <span className="hint">({spaces.items.length})</span>}
        </h2>
        {spacesLoading && <Spinner />}
        <ErrorMessage message={spaces.error} />
        {!spacesLoading && !spaces.error && spaces.items.length === 0 && (
          <p className="hint" style={{ fontSize: 15 }}>{firstName} has no spaces listed right now.</p>
        )}
        <div className="public-profile-grid">
          {spaces.items.map((space) => (
            <SpaceCard key={space.id} space={space} />
          ))}
        </div>
      </section>
    </div>
  )
}
