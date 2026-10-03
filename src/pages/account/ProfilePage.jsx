import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { formatMonthYear } from '../../utils/format'
import { passwordError, phoneError, toFullPhone, toLocalPhone } from '../../utils/validation'
import Avatar from '../../components/ui/Avatar'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Input from '../../components/ui/Input'
import PhoneInput from '../../components/ui/PhoneInput'
import StatusBadge from '../../components/ui/StatusBadge'
import './ProfilePage.css'

const roleNames = { user: 'Renter', owner: 'Space owner', admin: 'Admin' }
const idBadges = {
  pending: ['amber', 'Owner ID: pending review'],
  verified: ['green', 'Owner ID: verified'],
  rejected: ['red', 'Owner ID: not approved'],
}
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

// FR-02: the logged-in user's own profile: details, photo, password, and the
// email / owner-ID status. Only reachable when logged in (ProtectedRoute).
export default function ProfilePage() {
  const { user, setUser } = useContext(AuthContext)

  // Personal details form
  const [fullName, setFullName] = useState(user.fullName)
  const [phone, setPhone] = useState(toLocalPhone(user.phone))
  const [detailErrors, setDetailErrors] = useState({})
  const [detailMessage, setDetailMessage] = useState('')
  const [detailError, setDetailError] = useState('')
  const [savingDetails, setSavingDetails] = useState(false)

  // Profile photo
  const [photoError, setPhotoError] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  // Change password form
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [passwordErrors, setPasswordErrors] = useState({})
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordFormError, setPasswordFormError] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  async function saveDetails(event) {
    event.preventDefault()
    const found = {}
    if (!fullName.trim()) found.fullName = 'Enter your full name.'
    if (phoneError(phone)) found.phone = phoneError(phone)
    setDetailErrors(found)
    setDetailMessage('')
    setDetailError('')
    if (Object.keys(found).length > 0) return

    setSavingDetails(true)
    try {
      const data = await apiCall('patch', '/users/me', { fullName: fullName.trim(), phone: toFullPhone(phone) })
      setUser(data.user)
      setDetailMessage('Your details have been saved.')
    } catch (err) {
      setDetailError(err.message)
      setDetailErrors(err.fields)
    }
    setSavingDetails(false)
  }

  async function uploadPhoto(event) {
    const file = event.target.files[0]
    event.target.value = '' // lets the same file be chosen again after an error
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Choose a JPG, PNG or WebP image.')
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('The photo must be 5 MB or smaller.')
      return
    }

    setPhotoError('')
    setUploadingPhoto(true)
    try {
      const formData = new FormData()
      formData.append('photo', file)
      const data = await apiCall('post', '/users/me/photo', formData)
      setUser(data.user)
    } catch (err) {
      setPhotoError(err.message)
    }
    setUploadingPhoto(false)
  }

  function handlePasswordChange(event) {
    setPasswords({ ...passwords, [event.target.name]: event.target.value })
  }

  async function savePassword(event) {
    event.preventDefault()
    const found = {}
    if (!passwords.currentPassword) found.currentPassword = 'Enter your current password.'
    if (passwordError(passwords.newPassword)) found.newPassword = passwordError(passwords.newPassword)
    if (passwords.confirmPassword !== passwords.newPassword) found.confirmPassword = "The passwords don't match."
    setPasswordErrors(found)
    setPasswordMessage('')
    setPasswordFormError('')
    if (Object.keys(found).length > 0) return

    setSavingPassword(true)
    try {
      await apiCall('patch', '/users/me/password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      })
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setPasswordMessage('Your password has been changed.')
    } catch (err) {
      setPasswordFormError(err.message)
      setPasswordErrors(err.fields)
    }
    setSavingPassword(false)
  }

  const idBadge = idBadges[user.identityStatus]

  return (
    <div className="page">
      <h1 className="page-title">Your profile</h1>

      <div className="profile-layout">
        {/* Summary card */}
        <aside className="card profile-summary">
          <Avatar user={user} size={104} />
          <div className="profile-name">
            <p>{user.fullName}</p>
            <span className="hint">Member since {formatMonthYear(user.createdAt)}</span>
          </div>
          {idBadge && <StatusBadge status={user.identityStatus} label={idBadge[1]} />}
          <div className="profile-rows">
            <div className="profile-row">
              <span>Late cancellations</span>
              <strong>{user.lateCancellations}</strong>
            </div>
            <div className="profile-row">
              <span>Role</span>
              <strong>{roleNames[user.role]}</strong>
            </div>
          </div>
        </aside>

        <div className="profile-main">
          {/* Verification */}
          <section className="card section">
            <h2 className="section-title">Verification</h2>
            <div>
              <div className="profile-row profile-row-first">
                {user.emailVerified ? (
                  <>
                    <span className="profile-check"><Icon name="check" color="#1b6139" strokeWidth={2.5} /> Email address confirmed</span>
                    <StatusBadge status="verified" label="Done" />
                  </>
                ) : (
                  <>
                    <span className="profile-check"><Icon name="alert" color="#7a4f00" /> Email address not confirmed yet. Open the link we emailed you.</span>
                    <StatusBadge status="pending" label="Not confirmed" />
                  </>
                )}
              </div>

              {/* The owner ID is only shown to people who started listing a space */}
              {user.identityStatus === 'pending' && (
                <div className="profile-row">
                  <span className="profile-check"><Icon name="clock" color="#7a4f00" /> Owner ID (front and back) submitted · only needed to list a space</span>
                  <StatusBadge status="pending" />
                </div>
              )}
              {user.identityStatus === 'verified' && (
                <div className="profile-row">
                  <span className="profile-check"><Icon name="check" color="#1b6139" strokeWidth={2.5} /> Owner ID approved</span>
                  <StatusBadge status="verified" />
                </div>
              )}
              {user.identityStatus === 'rejected' && (
                <div className="profile-row">
                  <span className="profile-check">
                    <Icon name="alert" color="#9b2328" /> Owner ID not approved. <Link to="/host/verify-id">See why and upload again</Link>
                  </span>
                  <StatusBadge status="rejected" label="Not approved" />
                </div>
              )}
            </div>
          </section>

          {/* Personal details */}
          <form className="card section" onSubmit={saveDetails} noValidate>
            <h2 className="section-title">Personal details</h2>
            <ErrorMessage message={detailError} />
            <div className="grid-2">
              <Input
                label="Full name"
                name="fullName"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={detailErrors.fullName}
              />
              <PhoneInput value={phone} onChange={(e) => setPhone(e.target.value)} error={detailErrors.phone} />
              <Input label="Email" name="email" value={user.email} readOnly hint="Your email can't be changed." />
              <div className="field">
                <span className="label">Profile photo</span>
                <div className="profile-photo-row">
                  <Avatar user={user} size={44} />
                  <label className="btn btn-secondary">
                    {uploadingPhoto ? 'Uploading…' : 'Upload photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={uploadPhoto}
                      disabled={uploadingPhoto}
                      aria-label="Upload profile photo"
                    />
                  </label>
                </div>
                {photoError ? <span className="field-error">{photoError}</span> : <span className="hint">JPG, PNG or WebP, up to 5 MB.</span>}
              </div>
            </div>
            <div className="profile-actions">
              <Button type="submit" loading={savingDetails}>Save changes</Button>
              {detailMessage && <span className="success-message" role="status">{detailMessage}</span>}
            </div>
          </form>

          {/* Change password */}
          <form className="card section" onSubmit={savePassword} noValidate>
            <h2 className="section-title">Change password</h2>
            <ErrorMessage message={passwordFormError} />
            <div className="grid-3">
              <Input
                label="Current password"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                value={passwords.currentPassword}
                onChange={handlePasswordChange}
                error={passwordErrors.currentPassword}
              />
              <Input
                label="New password"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                value={passwords.newPassword}
                onChange={handlePasswordChange}
                error={passwordErrors.newPassword}
              />
              <Input
                label="Confirm new password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={passwords.confirmPassword}
                onChange={handlePasswordChange}
                error={passwordErrors.confirmPassword}
              />
            </div>
            <div className="profile-actions">
              <Button type="submit" loading={savingPassword}>Update password</Button>
              {passwordMessage && <span className="success-message" role="status">{passwordMessage}</span>}
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
