import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, owner, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

afterEach(() => vi.restoreAllMocks())

const space = {
  id: 3, ownerId: 2, status: 'awaiting_visit', title: 'Training hall – Raparin', categoryId: 6, capacity: 30,
  city: 'Sulaimani', addressText: 'Raparin, Mamostayan building', landmark: 'Next to Raparin park',
  photos: [{ id: 4, url: '/p/4.jpg', position: 0 }],
}
const categories = { items: [{ id: 6, name: 'Training or workshop room' }] }

// 8 Jan 2030 is a Tuesday. Times are UTC: 07:00Z = 10:00 in Sulaimani.
// The admin's office hours decide each time's type.
const slots = [
  { startsAt: '2030-01-08T07:00:00.000Z', endsAt: '2030-01-08T07:30:00.000Z', mode: 'in_person' },
  { startsAt: '2030-01-08T13:00:00.000Z', endsAt: '2030-01-08T13:30:00.000Z', mode: 'video' },
  { startsAt: '2030-01-09T09:00:00.000Z', endsAt: '2030-01-09T09:30:00.000Z', mode: 'in_person' },
]
const bookedVisit = {
  id: 9, spaceId: 3, startsAt: '2030-01-08T13:00:00.000Z', endsAt: '2030-01-08T13:30:00.000Z', mode: 'video',
  meetingLink: 'https://meet.google.com/abc-defg-hij', status: 'scheduled',
}

function visitApi({ s = space, visit = null, more = {} } = {}) {
  fakeApi({
    'get /auth/me': { user: owner },
    'get /spaces/3/manage': { space: s },
    'get /spaces/3/visit': { visit },
    'get /visit-slots/available': { items: slots },
    'get /categories': categories,
    ...more,
  })
}

describe('BookVisitPage', () => {
  it('lists the free times by day with their visit type, and the space on the side', async () => {
    visitApi()
    renderApp('/host/spaces/3/visit')
    expect(await screen.findByRole('heading', { level: 1, name: 'Book your verification visit' })).toBeInTheDocument()
    expect(screen.getByText('Tue 8 Jan')).toBeInTheDocument()
    expect(screen.getByText('Wed 9 Jan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tue 8 Jan, 10:00, In person' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tue 8 Jan, 16:00, Video call' })).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument() // the owner doesn't choose the type
    expect(screen.getByText('Training or workshop room · up to 30 people · Sulaimani')).toBeInTheDocument()
    expect(screen.getByText('Awaiting visit')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose a time first' })).toBeDisabled()
  })

  it('books the chosen time, then shows the booked visit', async () => {
    visitApi({ more: { 'post /spaces/3/visit': { visit: { ...bookedVisit, meetingLink: null } } } })
    renderApp('/host/spaces/3/visit')
    await userEvent.click(await screen.findByRole('button', { name: 'Tue 8 Jan, 16:00, Video call' }))
    expect(screen.getByRole('button', { name: 'Tue 8 Jan, 16:00, Video call' })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'Confirm visit: Tue 8 Jan, 16:00 · Video call' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/spaces/3/visit', { startsAt: '2030-01-08T13:00:00.000Z' })
    expect(await screen.findByText('Your visit is booked')).toBeInTheDocument()
    expect(screen.getByText('Tue 8 Jan 2030, 16:00 – 16:30')).toBeInTheDocument()
    expect(screen.getByText("We'll add the meeting link here before the call.")).toBeInTheDocument()
    expect(screen.getByText('Visit scheduled')).toBeInTheDocument()
  })

  it('reloads the free times when someone else just took the chosen one', async () => {
    visitApi({
      more: {
        'post /spaces/3/visit': () => {
          throw backendError(409, 'Someone just booked this time. Choose another one.')
        },
      },
    })
    renderApp('/host/spaces/3/visit')
    await userEvent.click(await screen.findByRole('button', { name: 'Tue 8 Jan, 10:00, In person' }))
    await userEvent.click(screen.getByRole('button', { name: /Confirm visit/ }))
    expect(await screen.findByText('Someone just booked this time. Choose another one.')).toBeInTheDocument()
    expect(apiCall.mock.calls.filter(([m, url]) => m === 'get' && url === '/visit-slots/available')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Choose a time first' })).toBeDisabled()
  })

  it('shows the meeting link of a booked video call, and cancels after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    visitApi({
      s: { ...space, status: 'visit_scheduled' },
      visit: bookedVisit,
      more: { 'delete /spaces/3/visit': { space } },
    })
    renderApp('/host/spaces/3/visit')
    expect(await screen.findByRole('link', { name: bookedVisit.meetingLink })).toHaveAttribute('href', bookedVisit.meetingLink)

    await userEvent.click(screen.getByRole('button', { name: 'Cancel visit' }))
    expect(apiCall).toHaveBeenCalledWith('delete', '/spaces/3/visit')
    expect(await screen.findByRole('heading', { name: 'Choose a time' })).toBeInTheDocument()
  })

  it('shows where we come for an in-person visit', async () => {
    visitApi({ s: { ...space, status: 'visit_scheduled' }, visit: { ...bookedVisit, mode: 'in_person', meetingLink: null } })
    renderApp('/host/spaces/3/visit')
    expect(await screen.findByText(/We'll come to Raparin, Mamostayan building/)).toBeInTheDocument()
  })

  it("can't cancel once the visit time has passed", async () => {
    const past = { ...bookedVisit, startsAt: '2020-01-08T13:00:00.000Z', endsAt: '2020-01-08T13:30:00.000Z' }
    visitApi({ s: { ...space, status: 'visit_scheduled' }, visit: past })
    renderApp('/host/spaces/3/visit')
    expect(await screen.findByText(/The visit time has passed/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel visit' })).not.toBeInTheDocument()
  })

  it('explains that a draft must be submitted first', async () => {
    visitApi({ s: { ...space, status: 'draft' } })
    renderApp('/host/spaces/3/visit')
    expect(await screen.findByText('Submit this space first. Then you can book its visit here.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Choose a time' })).not.toBeInTheDocument()
  })

  it('shows the exact reason when the chosen time is no longer offered', async () => {
    visitApi({
      more: {
        'post /spaces/3/visit': () => {
          throw backendError(400, 'Please correct the highlighted fields', { startsAt: 'Choose one of the offered visit times' })
        },
      },
    })
    renderApp('/host/spaces/3/visit')
    await userEvent.click(await screen.findByRole('button', { name: 'Tue 8 Jan, 10:00, In person' }))
    await userEvent.click(screen.getByRole('button', { name: /Confirm visit/ }))
    expect(await screen.findByText('Choose one of the offered visit times')).toBeInTheDocument()
  })
})
