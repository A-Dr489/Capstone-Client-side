import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))
// The real map needs WebGL, which the test browser doesn't have.
vi.mock('../../../components/ui/MapPicker', () => ({
  default: ({ lat, lng }) => <div>Map pin at {lat}, {lng}</div>,
}))

afterEach(() => vi.restoreAllMocks())

const items = [
  {
    id: 3, title: 'Training hall – Raparin', status: 'awaiting_visit', categoryName: 'Training or workshop room',
    capacity: 30, submittedAt: '2026-09-24T09:00:00Z', owner: { id: 2, fullName: 'Shilan Omer' }, visit: null,
  },
  {
    id: 2, title: 'Podcast studio – Bakhtiary', status: 'visit_scheduled', categoryName: 'Podcast or recording studio',
    capacity: 4, submittedAt: '2026-10-01T09:00:00Z', owner: { id: 2, fullName: 'Shilan Omer' },
    visit: { startsAt: '2030-01-08T13:00:00.000Z', mode: 'video' },
  },
]

function detail(item, extra = {}) {
  return {
    id: item.id, title: item.title, status: item.status, categoryName: item.categoryName, capacity: item.capacity,
    areaM2: 85, hourlyPriceIqd: 40000, securityDepositIqd: 50000, city: 'Sulaimani',
    addressText: 'Raparin, Mamostayan building', landmark: 'Next to Raparin park', lat: 35.57, lng: 45.44,
    amenityNames: ['Projector', 'Parking'], extraFeatures: ['Coffee machine'], description: 'A large hall.',
    photos: [{ id: 4, url: '/p/4.jpg', position: 0 }], submittedAt: item.submittedAt,
    ownershipDeclaredAt: item.submittedAt,
    owner: { id: 2, fullName: 'Shilan Omer', phone: '+9647509876543', identityStatus: 'verified' },
    visit: null,
    ...extra,
  }
}

function adminApi(more = {}) {
  fakeApi({
    'get /auth/me': { user: admin },
    'get /admin/spaces': { items, total: 2 },
    'get /admin/spaces/3': { space: detail(items[0]) },
    'get /admin/spaces/2': {
      space: detail(items[1], { visit: { startsAt: '2030-01-08T13:00:00.000Z', mode: 'video' } }),
    },
    ...more,
  })
}

describe('AdminSpacesPage', () => {
  it('lists the spaces waiting for a visit and opens the first one', async () => {
    adminApi()
    renderApp('/admin/spaces')
    expect(await screen.findByRole('heading', { level: 2, name: 'Training hall – Raparin' })).toBeInTheDocument()

    const queue = within(screen.getByRole('table'))
    expect(queue.getByRole('button', { name: 'Podcast studio – Bakhtiary' })).toBeInTheDocument()
    expect(queue.getByText('Visit Tue 8 Jan')).toBeInTheDocument()

    expect(screen.getByText(/Submitted Thu 24 Sep 2026 by Shilan Omer \(identity verified\)/)).toBeInTheDocument()
    expect(screen.getByText('30 people · 85 m²')).toBeInTheDocument()
    expect(screen.getByText('40,000 IQD / hour · deposit 50,000 IQD')).toBeInTheDocument()
    expect(screen.getByText('Projector, Parking, Coffee machine')).toBeInTheDocument()
    expect(screen.getByText('Ownership confirmed Thu 24 Sep')).toBeInTheDocument()
    expect(screen.getByText('Map pin at 35.57, 45.44')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Photo 1 of Training hall – Raparin' })).toBeInTheDocument()
  })

  it('shows the booked visit when another space is opened', async () => {
    adminApi()
    renderApp('/admin/spaces')
    await userEvent.click(await screen.findByRole('button', { name: 'Podcast studio – Bakhtiary' }))
    expect(await screen.findByText('Tue 8 Jan 2030, 16:00 · Video call')).toBeInTheDocument()
    expect(screen.getByText('Rejecting also cancels the booked visit and frees its time.')).toBeInTheDocument()
  })

  it('needs a reason to reject, then removes the space and opens the next one', async () => {
    adminApi({ 'post /admin/spaces/3/reject': { space: { ...detail(items[0]), status: 'rejected' } } })
    renderApp('/admin/spaces')
    await screen.findByRole('heading', { level: 2, name: 'Training hall – Raparin' })

    await userEvent.click(screen.getByRole('button', { name: 'Reject listing' }))
    expect(screen.getByText('Write a reason, so the owner knows what to fix.')).toBeInTheDocument()
    expect(apiCall).not.toHaveBeenCalledWith('post', '/admin/spaces/3/reject', expect.anything())

    await userEvent.type(screen.getByLabelText(/Reject before the visit/), 'Residential bedroom ')
    await userEvent.click(screen.getByRole('button', { name: 'Reject listing' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/spaces/3/reject', { reason: 'Residential bedroom' })
    expect(await screen.findByText(/"Training hall – Raparin" was rejected/)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Podcast studio – Bakhtiary' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Training hall – Raparin' })).not.toBeInTheDocument()
  })

  it('says so when nothing is waiting', async () => {
    fakeApi({ 'get /auth/me': { user: admin }, 'get /admin/spaces': { items: [], total: 0 } })
    renderApp('/admin/spaces')
    expect(await screen.findByText('No spaces are waiting for a visit.')).toBeInTheDocument()
  })
})
