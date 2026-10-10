import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

function person(id, fullName) {
  return { id, fullName, email: `${fullName.split(' ')[0].toLowerCase()}@example.com` }
}

const pendingItems = [
  { id: 3, status: 'pending', createdAt: '2026-10-06T10:00:00Z', reviewedAt: null, rejectionReason: null, isResubmission: true, user: person(6, 'Lana Jalal') },
  { id: 4, status: 'pending', createdAt: '2026-10-06T12:00:00Z', reviewedAt: null, rejectionReason: null, isResubmission: false, user: person(4, 'Rozhan Aziz') },
]

// The detail answer for one list item.
function detail(item, extra = {}) {
  return {
    verification: {
      ...item,
      previousRejectionReason: null,
      idFrontUrl: `/files/${item.id}-front.jpg`,
      idBackUrl: `/files/${item.id}-back.jpg`,
      user: { ...item.user, phone: '+9647701234567', emailVerified: true, profilePhotoUrl: null, createdAt: '2026-09-20T09:00:00Z' },
      ...extra,
    },
  }
}

function adminApi(more = {}) {
  fakeApi({
    'get /auth/me': { user: admin },
    'get /admin/identity': (_, params) => {
      if (params.status === 'pending') return { items: pendingItems, total: 2 }
      if (params.status === 'approved') {
        const approved = { ...pendingItems[1], id: 1, status: 'approved', reviewedAt: '2026-10-01T10:00:00Z', isResubmission: false }
        return { items: [approved], total: 1 }
      }
      return { items: [], total: 0 }
    },
    'get /admin/identity/3': detail(pendingItems[0], { previousRejectionReason: 'The photo is blurry.' }),
    'get /admin/identity/4': detail(pendingItems[1]),
    'get /admin/identity/1': detail({ ...pendingItems[1], id: 1, status: 'approved', reviewedAt: '2026-10-01T10:00:00Z' }),
    ...more,
  })
}

describe('AdminIdentityPage', () => {
  it('lists the pending queue and opens the first submission with both photos', async () => {
    adminApi()
    renderApp('/admin/identity')

    expect(await screen.findByRole('tab', { name: 'Pending (2)' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Resubmitted')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Lana Jalal' })).toBeInTheDocument()
    expect(screen.getByText(/Previous rejection:/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'ID front of Lana Jalal' })).toHaveAttribute('src', '/files/3-front.jpg')
    expect(screen.getByRole('img', { name: 'ID back of Lana Jalal' })).toHaveAttribute('src', '/files/3-back.jpg')
  })

  it('opens another submission from the queue', async () => {
    adminApi()
    renderApp('/admin/identity')
    await screen.findByRole('heading', { name: 'Lana Jalal' })
    await userEvent.click(screen.getByRole('button', { name: /Rozhan Aziz/ }))
    expect(await screen.findByRole('heading', { name: 'Rozhan Aziz' })).toBeInTheDocument()
  })

  it('approves, removes the person from the queue and opens the next one', async () => {
    adminApi({ 'post /admin/identity/3/approve': { verification: {} } })
    renderApp('/admin/identity')
    await screen.findByRole('heading', { name: 'Lana Jalal' })
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))

    expect(apiCall).toHaveBeenCalledWith('post', '/admin/identity/3/approve')
    expect(await screen.findByText("Lana Jalal's ID was approved.")).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Rozhan Aziz' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pending (1)' })).toBeInTheDocument()
  })

  it('needs a reason to reject, and a quick reason fills the box', async () => {
    adminApi({ 'post /admin/identity/3/reject': { verification: {} } })
    renderApp('/admin/identity')
    await screen.findByRole('heading', { name: 'Lana Jalal' })

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(screen.getByText('Write a reason, so the user knows what to fix.')).toBeInTheDocument()
    expect(apiCall).not.toHaveBeenCalledWith('post', '/admin/identity/3/reject', expect.anything())

    await userEvent.click(screen.getByRole('button', { name: 'ID has expired' }))
    expect(screen.getByLabelText('Or reject with a reason (the user sees it)')).toHaveValue('The ID has expired. Please upload a valid ID.')

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/identity/3/reject', { reason: 'The ID has expired. Please upload a valid ID.' })
    expect(await screen.findByText(/Lana Jalal's ID was rejected/)).toBeInTheDocument()
  })

  it('shows past decisions read-only in the Approved tab', async () => {
    adminApi()
    renderApp('/admin/identity')
    await screen.findByRole('heading', { name: 'Lana Jalal' })
    await userEvent.click(screen.getByRole('tab', { name: 'Approved' }))

    expect(apiCall).toHaveBeenCalledWith('get', '/admin/identity', null, { status: 'approved', limit: 100 })
    expect(await screen.findByRole('heading', { name: 'Rozhan Aziz' })).toBeInTheDocument()
    expect(screen.getByText('Approved', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('says so when the queue is empty', async () => {
    adminApi()
    renderApp('/admin/identity')
    await screen.findByRole('heading', { name: 'Lana Jalal' })
    await userEvent.click(screen.getByRole('tab', { name: 'Rejected' }))
    expect(await screen.findByText('Nothing here right now.')).toBeInTheDocument()
  })
})
