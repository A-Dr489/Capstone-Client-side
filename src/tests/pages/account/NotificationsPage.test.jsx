import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { emitSocket, fakeApi, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const note = (n, extra) => ({
  id: `n${n}`, type: 'booking_declined', title: `Title ${n}`, body: `Body ${n}`, link: '/bookings',
  readAt: '2030-01-07T16:00:00Z', createdAt: '2030-01-07T15:00:00Z', ...extra,
})

function answers(items, more = {}) {
  fakeApi({
    'get /auth/me': { user: renter },
    'get /conversations/unread-count': { count: 0 },
    'get /notifications/unread-count': { count: 0 },
    'get /notifications': (data, query) => ({ items: items.slice((query.page - 1) * query.limit, query.page * query.limit), total: items.length }),
    'post /notifications/read-all': { count: 0 },
    ...more,
  })
}

// The list on the page (not the bell's).
function pageList() {
  return screen.getByRole('heading', { level: 1, name: 'Notifications' }).closest('.page')
}

describe('NotificationsPage', () => {
  it('lists the notifications 20 at a time, with "Show more notifications"', async () => {
    answers(Array.from({ length: 23 }, (_, i) => note(i + 1)))
    renderApp('/notifications')
    expect(await screen.findByText('Title 20')).toBeInTheDocument()
    expect(screen.queryByText('Title 21')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show more notifications' }))
    expect(await screen.findByText('Title 23')).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('get', '/notifications', null, { page: 2, limit: 20 })
  })

  it('marks all as read', async () => {
    answers([note(1, { readAt: null }), note(2)])
    renderApp('/notifications')
    await screen.findByText('Title 1')
    expect(within(pageList()).getByLabelText('Unread')).toBeInTheDocument()
    await userEvent.click(within(pageList()).getByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => expect(within(pageList()).queryByLabelText('Unread')).not.toBeInTheDocument())
    expect(apiCall).toHaveBeenCalledWith('post', '/notifications/read-all')
  })

  it('shows a new notification live at the top', async () => {
    answers([note(1)])
    renderApp('/notifications')
    await screen.findByText('Title 1')
    emitSocket('notification:new', { notification: note(2, { title: 'Starts in 1 hour', readAt: null }) })
    const titles = within(pageList()).getAllByRole('button', { name: /Title|Starts/ })
    expect(titles[0]).toHaveTextContent('Starts in 1 hour')
  })

  it('says when there are none', async () => {
    answers([])
    renderApp('/notifications')
    expect(await screen.findByText(/No notifications yet/)).toBeInTheDocument()
  })
})
