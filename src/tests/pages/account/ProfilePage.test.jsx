import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

describe('ProfilePage', () => {
  it('shows the user summary and the email status', async () => {
    fakeApi({ 'get /auth/me': { user: renter } })
    renderApp('/profile')
    await screen.findByRole('heading', { level: 1, name: 'Your profile' })

    expect(screen.getByText('Member since September 2026')).toBeInTheDocument()
    expect(screen.getByText('Renter')).toBeInTheDocument()
    expect(screen.getByText('Email address confirmed')).toBeInTheDocument()
    expect(screen.getByText('Done')).toHaveClass('badge-green')
    // the details form starts with the saved values
    expect(screen.getByLabelText('Full name')).toHaveValue('Dara Kamal')
    expect(screen.getByLabelText('Phone number')).toHaveValue('770 123 4567')
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly')
  })

  it('shows your own strikes, separate from late cancellations, and asks for them again on opening', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /users/me/standing': { strikes: 1, blocked: false, bookingBlockedUntil: null } })
    renderApp('/profile')
    expect(await screen.findByText('1 of 4')).toBeInTheDocument()
    expect(screen.getByText('Strikes')).toBeInTheDocument()
    expect(screen.getByText(/After 3 warnings, the 4th blocks booking for 7 days\. 90 days without a new strike/)).toBeInTheDocument()
    expect(screen.getByText('Late cancellations').nextElementSibling).toHaveTextContent('0') // a strike isn't a late cancellation
    // once after login (AuthContext) and once more when the profile opens
    expect(apiCall.mock.calls.filter(([, url]) => url === '/users/me/standing').length).toBeGreaterThanOrEqual(2)
  })

  it('says until when you are blocked', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /users/me/standing': { strikes: 4, blocked: true, bookingBlockedUntil: '2026-11-30T11:00:00Z' } })
    renderApp('/profile')
    expect(await screen.findByText('4 of 4')).toBeInTheDocument()
    expect(screen.getByText(/You can't book or take bookings until Mon 30 Nov 2026, 14:00\./)).toBeInTheDocument()
  })

  it('never mentions an owner ID (ID checks were removed)', async () => {
    fakeApi({ 'get /auth/me': { user: owner } })
    renderApp('/profile')
    await screen.findByRole('heading', { level: 1, name: 'Your profile' })
    expect(screen.queryByText(/Owner ID/)).not.toBeInTheDocument()
  })

  it('saves the name and phone, and updates the page', async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'patch /users/me': (data) => ({ user: { ...owner, ...data } }),
    })
    renderApp('/profile')
    const nameInput = await screen.findByLabelText('Full name')
    await userEvent.clear(nameInput)
    await userEvent.type(nameInput, 'Shilan Omer Ali')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(apiCall).toHaveBeenCalledWith('patch', '/users/me', { fullName: 'Shilan Omer Ali', phone: '+9647701234567' })
    expect(await screen.findByText('Your details have been saved.')).toBeInTheDocument()
    // the new name shows in the summary card and in the navbar's account menu
    expect(screen.getAllByText('Shilan Omer Ali')).toHaveLength(2)
  })

  it('blocks a new password that does not match its confirmation', async () => {
    fakeApi({ 'get /auth/me': { user: renter } })
    renderApp('/profile')
    await userEvent.type(await screen.findByLabelText('Current password'), 'password1')
    await userEvent.type(screen.getByLabelText('New password'), 'newpass123')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass124')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument()
    expect(apiCall).not.toHaveBeenCalledWith('patch', '/users/me/password', expect.anything())
  })

  it('shows a wrong current password under that field', async () => {
    fakeApi({
      'get /auth/me': { user: renter },
      'patch /users/me/password': () => {
        throw backendError(400, 'Please fix the highlighted fields.', { currentPassword: 'This is not your current password.' })
      },
    })
    renderApp('/profile')
    await userEvent.type(await screen.findByLabelText('Current password'), 'wrong1234')
    await userEvent.type(screen.getByLabelText('New password'), 'newpass123')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass123')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(await screen.findByText('This is not your current password.')).toBeInTheDocument()
  })

  it('refuses a photo larger than 5 MB without uploading it', async () => {
    fakeApi({ 'get /auth/me': { user: renter } })
    renderApp('/profile')
    const bigPhoto = new File(['x'], 'big.jpg', { type: 'image/jpeg' })
    Object.defineProperty(bigPhoto, 'size', { value: 6 * 1024 * 1024 })
    await userEvent.upload(await screen.findByLabelText('Upload profile photo'), bigPhoto)

    expect(screen.getByText('The photo must be 5 MB or smaller.')).toBeInTheDocument()
    expect(apiCall).not.toHaveBeenCalledWith('post', '/users/me/photo', expect.anything())
  })

  it('uploads a photo as form data', async () => {
    fakeApi({
      'get /auth/me': { user: renter },
      'post /users/me/photo': { user: { ...renter, profilePhotoUrl: '/uploads/me.jpg' } },
    })
    renderApp('/profile')
    const photo = new File(['x'], 'me.png', { type: 'image/png' })
    await userEvent.upload(await screen.findByLabelText('Upload profile photo'), photo)

    const [, , body] = apiCall.mock.calls.find(([method, url]) => method === 'post' && url === '/users/me/photo')
    expect(body.get('photo')).toBe(photo)
  })
})
