import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const photo = (name) => new File(['x'], name, { type: 'image/jpeg' })

describe('IdentityVerificationPage', () => {
  it('needs both sides before it can be submitted', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /verification/identity': { verification: null } })
    renderApp('/host/verify-id')
    const submit = await screen.findByRole('button', { name: 'Submit for review' })
    expect(submit).toBeDisabled()
    expect(screen.getByText('Add both sides to submit.')).toBeInTheDocument()

    await userEvent.upload(screen.getByLabelText('1. ID card – front'), photo('front.jpg'))
    expect(submit).toBeDisabled() // still missing the back

    await userEvent.upload(screen.getByLabelText('2. ID card – back'), photo('back.jpg'))
    expect(submit).toBeEnabled()
    expect(screen.queryByText('Add both sides to submit.')).not.toBeInTheDocument()
  })

  it('refuses a file that is not a photo', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /verification/identity': { verification: null } })
    renderApp('/host/verify-id')
    const pdf = new File(['x'], 'id.pdf', { type: 'application/pdf' })
    // applyAccept: false lets the test pick a file the browser's dialog would normally hide
    await userEvent.upload(await screen.findByLabelText('1. ID card – front'), pdf, { applyAccept: false })
    expect(screen.getByText('Choose a JPG, PNG or WebP image.')).toBeInTheDocument()
  })

  it('sends both photos as form data, then shows "being reviewed" and the banner', async () => {
    fakeApi({
      'get /auth/me': { user: renter },
      'get /verification/identity': { verification: null },
      'post /verification/identity': {
        verification: { id: 9, status: 'pending', rejectionReason: null, createdAt: '2026-10-07T10:00:00Z', reviewedAt: null },
      },
    })
    renderApp('/host/verify-id')
    const front = photo('front.jpg')
    const back = photo('back.jpg')
    await userEvent.upload(await screen.findByLabelText('1. ID card – front'), front)
    await userEvent.upload(screen.getByLabelText('2. ID card – back'), back)
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }))

    const [, , body] = apiCall.mock.calls.find(([method, url]) => method === 'post' && url === '/verification/identity')
    expect(body.get('idFront')).toBe(front)
    expect(body.get('idBack')).toBe(back)
    expect(await screen.findByText('Your ID is being reviewed')).toBeInTheDocument()
    expect(screen.getByText(/Your owner ID is being reviewed/)).toBeInTheDocument() // the yellow banner
  })

  it('shows the admin reason after a rejection, with the form to try again', async () => {
    fakeApi({
      'get /auth/me': { user: { ...renter, identityStatus: 'rejected' } },
      'get /verification/identity': {
        verification: { id: 2, status: 'rejected', rejectionReason: 'The photo is blurry.', createdAt: '2026-10-01T10:00:00Z', reviewedAt: '2026-10-02T10:00:00Z' },
      },
    })
    renderApp('/host/verify-id')
    expect(await screen.findByText(/Reason from the admin: "The photo is blurry."/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit for review' })).toBeInTheDocument()
  })

  it('shows "verified" without a form once the ID is approved', async () => {
    fakeApi({
      'get /auth/me': { user: { ...renter, identityStatus: 'verified' } },
      'get /verification/identity': {
        verification: { id: 2, status: 'approved', rejectionReason: null, createdAt: '2026-10-01T10:00:00Z', reviewedAt: '2026-10-02T10:00:00Z' },
      },
    })
    renderApp('/host/verify-id')
    expect(await screen.findByText('Your ID is verified')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit for review' })).not.toBeInTheDocument()
  })

  it('shows "verified", not the upload form, to a verified account with no submission on record', async () => {
    fakeApi({
      'get /auth/me': { user: { ...renter, identityStatus: 'verified' } },
      'get /verification/identity': { verification: null },
    })
    renderApp('/host/verify-id')
    expect(await screen.findByText('Your ID is verified')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit for review' })).not.toBeInTheDocument()
  })

  it("shows the backend's complaint under the photo it is about", async () => {
    const message = 'Only JPG, PNG or WebP images are allowed'
    fakeApi({
      'get /auth/me': { user: renter },
      'get /verification/identity': { verification: null },
      'post /verification/identity': () => {
        throw backendError(400, message, { idBack: message })
      },
    })
    renderApp('/host/verify-id')
    await userEvent.upload(await screen.findByLabelText('1. ID card – front'), photo('front.jpg'))
    await userEvent.upload(screen.getByLabelText('2. ID card – back'), photo('back.jpg'))
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(await screen.findAllByText(message)).toHaveLength(2) // the banner, and under the back photo
  })
})
