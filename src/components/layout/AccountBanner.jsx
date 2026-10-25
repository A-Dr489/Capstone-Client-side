import { useContext, useState } from 'react'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import Icon from '../ui/display/Icon'
import './AccountBanner.css'

// The yellow bar under the navbar while the user's email isn't confirmed (it blocks booking,
// messaging and listing). The owner-ID messages were removed with ID checks on 18 Oct 2026.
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

  return null
}
