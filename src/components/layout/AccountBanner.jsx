import { useContext, useState } from 'react'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { formatDate, formatTime } from '../../utils/format'
import Icon from '../ui/display/Icon'
import './AccountBanner.css'

// The bar under the navbar: yellow while the user's email isn't confirmed (it blocks booking,
// messaging and listing); red while they are blocked from booking (Phase 4.C, the strike system).
// The owner-ID messages were removed with ID checks on 18 Oct 2026.
export default function AccountBanner() {
  const { user, setUser, standing } = useContext(AuthContext)
  const [resendState, setResendState] = useState('') // '' | 'sending' | 'sent' | 'failed'

  if (!user) return null

  async function resend() {
    setResendState('sending')
    try {
      await apiCall('post', '/auth/resend-verification')
      setResendState('sent')
    } catch (err) {
      setResendState('failed')
      // 409 = the email is already confirmed (e.g. in another browser): refresh the user, so this banner goes away
      if (err.status === 409) {
        apiCall('get', '/auth/me').then((data) => setUser(data.user)).catch(() => {})
      }
    }
  }

  if (!user.emailVerified) {
    return (
      <div className="account-banner" role="status">
        <Icon name="alert" size={20} />
        <span>
          Confirm your email to book, message and list spaces. We sent a link to <strong>{user.email}</strong>.{' '}
          {resendState === 'sent' && 'A new link is on its way.'}
          {resendState === 'failed' && 'Sending failed. Please try again.'}
        </span>
        {resendState !== 'sent' && (
          <button type="button" className="account-banner-button" onClick={resend} disabled={resendState === 'sending'}>
            {resendState === 'sending' ? 'Sending…' : 'Send a new link'}
          </button>
        )}
      </div>
    )
  }

  // Phase 4.C: blocked from booking (4 strikes, or a suspension by our team).
  if (standing && standing.blocked) {
    const until = `${formatDate(standing.bookingBlockedUntil)}, ${formatTime(standing.bookingBlockedUntil)}`
    return (
      <div className="account-banner account-banner-blocked" role="status">
        <Icon name="alert" size={20} />
        <span>
          You can't book or take bookings until <strong>{until}</strong>. You can still log in, chat and finish the bookings
          you already have.
        </span>
      </div>
    )
  }

  return null
}
