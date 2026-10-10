import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import Icon from '../ui/Icon'
import './AccountBanner.css'

// The yellow bar under the navbar that tells the user what to do next with their account.
// Only one message shows at a time; the email comes first because it blocks the most.
export default function AccountBanner() {
  const { user, setUser } = useContext(AuthContext)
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

  if (user.identityStatus === 'pending') {
    return (
      <div className="account-banner" role="status">
        <Icon name="clock" size={20} />
        <span>Your owner ID is being reviewed. You can already book spaces; you can submit your listing once the ID is approved.</span>
      </div>
    )
  }

  if (user.identityStatus === 'rejected') {
    return (
      <div className="account-banner" role="status">
        <Icon name="alert" size={20} />
        <span>
          Your owner ID was not approved. <Link to="/host/verify-id">See why and upload it again</Link>.
        </span>
      </div>
    )
  }

  return null
}
