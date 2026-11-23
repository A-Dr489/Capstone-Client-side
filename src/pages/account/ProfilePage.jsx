import { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { formatDate, formatMonthYear, formatTime } from '../../utils/format'
import { imageFileError, passwordError, phoneError, toFullPhone, toLocalPhone } from '../../utils/validation'
import Avatar from '../../components/ui/display/Avatar'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Icon from '../../components/ui/display/Icon'
import Input from '../../components/ui/form/Input'
import PhoneInput from '../../components/ui/form/PhoneInput'
import StatusBadge from '../../components/ui/display/StatusBadge'
import './ProfilePage.css'

const roleNames = { user: 'Renter', owner: 'Space owner', admin: 'Admin' }

// FR-02: the logged-in user's own profile: details, photo, password, and whether the
// email is confirmed. Only reachable when logged in (ProtectedRoute).
export default function ProfilePage() {
  const { user, setUser, standing, reloadStanding } = useContext(AuthContext)
  // The strike count may have changed since login (an admin, a dispute decision): ask again.
  useEffect(() => reloadStanding(), [reloadStanding])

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
    const problem = imageFileError(file)
    setPhotoError(problem)
    if (problem) return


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
          <div className="profile-rows">
            <div className="profile-row">
              <span>Late cancellations</span>
              <strong>{user.lateCancellations}</strong>
            </div>
            {/* Your own strikes (4.D, your choice: only here, never on the public profile) */}
            {standing && (
              <div className="profile-row">
                <span>Strikes</span>
                <strong>{standing.strikes} of 4</strong>
              </div>
            )}
            <div className="profile-row">
              <span>Role</span>
              <strong>{roleNames[user.role]}</strong>
            </div>
          </div>
          {standing && (standing.strikes > 0 || standing.blocked) && (
            <p className="hint profile-strikes-hint">
              {standing.blocked
                ? `You can't book or take bookings until ${formatDate(standing.bookingBlockedUntil)}, ${formatTime(standing.bookingBlockedUntil)}.`
                : 'Late cancellations and no-shows add a strike. After 3 warnings, the 4th blocks booking for 7 days.'}{' '}
              90 days without a new strike reset the count to 0.
            </p>
          )}
        </aside>

        <div className="profile-main">
          {/* Email confirmation */}
          <section className="card section">
            <h2 className="section-title">Email</h2>
            <div>
              <div className="profile-row profile-row-first">
                {user.emailVerified ? (
                  <>
                    <span className="profile-check"><Icon name="check" color="#1b6139" strokeWidth={2.5} /> Email address confirmed</span>
                    <StatusBadge status="done" />
                  </>
                ) : (
                  <>
                    <span className="profile-check"><Icon name="alert" color="#7a4f00" /> Email address not confirmed yet. Open the link we emailed you.</span>
                    <StatusBadge status="waiting" label="Not confirmed" />
                  </>
                )}
              </div>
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
