import { useContext, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../../contexts/AuthContext'
import apiCall from '../../../utils/apiCall'
import Button from '../form/Button'

// Opens the chat about a space (FR-14): finds or starts the conversation, then goes to it.
//   <MessageButton spaceId={space.id} ownerId={space.owner.id} />            renter -> owner
//   <MessageButton spaceId={id} renterId={booking.renter.id} label="…" />   owner -> someone who booked
// Logged out: a link to the login page. Unconfirmed email: disabled, with a hint.
// It shows nothing on the owner's own space.
export default function MessageButton({ spaceId, ownerId, renterId, label = 'Message the owner', variant = 'secondary', fullWidth }) {
  const { user } = useContext(AuthContext)
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!user) {
    return <Link to="/login" className={`btn btn-${variant}${fullWidth ? ' btn-full' : ''}`}>Log in to message the owner</Link>
  }
  if (ownerId && user.id === ownerId) return null

  async function open() {
    setBusy(true)
    setError('')
    try {
      const data = await apiCall('post', '/conversations', renterId ? { spaceId, renterId } : { spaceId })
      navigate(`/messages/${data.conversation.id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant={variant} fullWidth={fullWidth} onClick={open} loading={busy} disabled={!user.emailVerified}>
        {label}
      </Button>
      {!user.emailVerified && <span className="hint">Confirm your email address to send messages.</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </>
  )
}
