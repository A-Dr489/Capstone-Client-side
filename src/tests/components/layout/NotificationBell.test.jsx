import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, emitSocket, fakeApi, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const note = (id, extra) => ({
  id, type: 'booking_requested', title: `Title ${id}`, body: `Body ${id}`, link: `/bookings/b-${id}`,
  readAt: null, createdAt: '2030-01-07T15:00:00Z', ...extra,
})

function answers(more = {}) {
  let count = 2
  fakeApi({
    'get /auth/me': { user: renter },
    'get /conversations/unread-count': { count: 0 },
    'get /notifications/unread-count': () => ({ count }),
    'get /notifications': { items: [note('n1'), note('n2'), note('n3', { readAt: '2030-01-07T16:00:00Z' })], total: 3 },
    'post /notifications/n1/read': () => {
      count = 1
      return { notification: { ...note('n1'), readAt: '2030-01-07T17:00:00Z' } }
    },
    'post /notifications/read-all': () => {
      count = 0
      return { count: 0 }
    },
    'get /bookings/b-n1': () => {
      throw backendError(404, 'Booking not found')
    },
    ...more,
  })
}

describe('NotificationBell', () => {
  it('shows the unread count and the latest notifications when opened', async () => {
    answers()
    renderApp('/')
    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' })
    await userEvent.click(bell)
    const menu = screen.getByRole('region', { name: 'Latest notifications' })
    expect(await within(menu).findByText('Title n1')).toBeInTheDocument()
    expect(within(menu).getAllByLabelText('Unread')).toHaveLength(2)
    expect(apiCall).toHaveBeenCalledWith('get', '/notifications', null, { page: 1, limit: 10 })
    expect(within(menu).getByRole('link', { name: 'See all notifications' })).toHaveAttribute('href', '/notifications')
  })

  it('opens a notification: marks it read, counts again and goes to its link', async () => {
    answers()
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }))
    await userEvent.click(await screen.findByRole('button', { name: /Title n1/ }))
    expect(apiCall).toHaveBeenCalledWith('post', '/notifications/n1/read')
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Latest notifications' })).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: "This booking isn't available" })).toBeInTheDocument() // its link opened
  })

  it('marks all as read', async () => {
    answers()
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Mark all as read' }))
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Unread')).not.toBeInTheDocument()
  })

  it('rings live: the count goes up and the open drop-down shows the new one', async () => {
    answers()
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }))
    await screen.findByText('Title n1')
    emitSocket('notification:new', { notification: note('n9', { title: 'Request accepted' }) })
    expect(screen.getByRole('button', { name: 'Notifications, 3 unread' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Latest notifications' })).getAllByRole('button', { name: /Title|Request/ })[0]).toHaveTextContent('Request accepted')
  })
})
