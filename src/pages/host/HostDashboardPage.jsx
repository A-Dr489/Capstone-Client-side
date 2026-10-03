import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import Icon from '../../components/ui/Icon'

// The ID prompt for each owner-ID status. Nothing is shown once the ID is verified.
const idPrompts = {
  unverified: {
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

// FR-05: the host's spaces. Phase 1.C adds the ID prompt; Phase 1.D adds the spaces themselves.
export default function HostDashboardPage() {
  const { user } = useContext(AuthContext)
  const prompt = idPrompts[user.identityStatus]

  return (
    <div className="page">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 className="page-title">Your spaces</h1>
        <p className="hint" style={{ fontSize: 15 }}>Every new space is visited by our team before it goes live.</p>
      </div>

      {prompt && (
        <div className="info-box" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Icon name={prompt.icon} size={22} color="var(--navy)" />
          <p style={{ flex: '1 1 300px' }}>{prompt.text}</p>
          <Link to="/host/verify-id" className="btn btn-primary btn-sm">{prompt.link}</Link>
        </div>
      )}

      <p className="hint">Your spaces will be listed here (Phase 1.D).</p>
    </div>
  )
}
