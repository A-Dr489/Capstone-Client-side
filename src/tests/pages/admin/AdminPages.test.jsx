import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const stats = {
  users: { total: 12, owners: 4, blocked: 1, banned: 1 },
  spaces: { draft: 1, published: 5, paused: 1, removed: 1 },
  bookingsThisMonth: { pending: 2, accepted: 3, in_progress: 0, completed: 9, cancelled: 1, declined: 0, expired: 0, missed: 1, timed_out: 0 },
  disputes: { awaiting_response: 1, under_review: 2 },
  openReports: 3,
}
const sara = {
  id: 'u3', fullName: 'Sara Mahmoud', email: 'sara@x.test', phone: '+9647501112233', role: 'user', accountStatus: 'active',
  strikes: 2, blocked: false, bookingBlockedUntil: null, lateCancellations: 2, createdAt: '2026-09-01T00:00:00Z',
}
const space = { id: 's7', title: 'Rooftop for events', status: 'published', city: 'Sulaimani', owner: { id: 'u6', fullName: 'Rebaz Kareem' }, publishedAt: '2026-10-01T00:00:00Z', upcomingBookings: 2, removedReason: null }
const report = {
  id: 'rep1', targetType: 'message', targetId: 'm7', target: { label: 'A message from Rebaz Kareem', link: '/users/u6', excerpt: 'Pay me outside the app.' },
  reason: 'scam', details: null, reporter: { id: 'u1', fullName: 'Shilan Ahmed', role: 'user' }, status: 'open', adminNote: null, createdAt: '2026-11-15T10:00:00Z', closedAt: null,
  reportedUser: { ...sara, id: 'u6', fullName: 'Rebaz Kareem', role: 'owner', strikes: 1 }, reportedSpace: null,
}

describe('admin pages (Phase 4.C)', () => {
  it('shows the dashboard tiles, linking to each list', async () => {
    fakeApi({ 'get /auth/me': { user: admin }, 'get /admin/stats': stats })
    renderApp('/admin')
    const disputes = (await screen.findByText('Disputes to decide')).closest('a')
    expect(disputes).toHaveAttribute('href', '/admin/disputes')
    expect(within(disputes).getByText('2')).toBeInTheDocument()
    expect(screen.getByText('Open reports').closest('a')).toHaveAttribute('href', '/admin/reports')
    expect(screen.getByText('4 owners · 1 blocked · 1 banned')).toBeInTheDocument()
    // This month: 16 in all; 11 are over (9 completed, 1 cancelled, 1 missed) → 82% · 9% · 9%
    const bookings = screen.getByRole('region', { name: /^Bookings in / })
    expect(within(bookings).getByText('Total').parentElement).toHaveTextContent('16')
    expect(within(bookings).getByText('Completed', { selector: '.admin-tile-title' }).parentElement).toHaveTextContent('82%')
    expect(within(bookings).getByText('Cancelled', { selector: '.admin-tile-title' }).parentElement).toHaveTextContent('9%')
    expect(within(bookings).getByText(/out of the 11 bookings that are already over/)).toBeInTheDocument()
    const upcoming = within(bookings).getByText('Upcoming or in progress').closest('li')
    expect(upcoming).toHaveTextContent('5') // 2 waiting + 3 confirmed
    expect(upcoming).toHaveTextContent('31%')
    expect(upcoming).toHaveTextContent('2 waiting for the owner')
    expect(within(bookings).getByText('Completed', { selector: '.admin-tile-title' }).parentElement.children).toHaveLength(2) // no month before: not sent here
  })

  it("names the months, and shows the month before's rates when the backend sends them", async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 10)) // January: the month before is in another year
    const lastMonth = { ...stats.bookingsThisMonth, completed: 6, cancelled: 2, missed: 2, timed_out: 0 } // 10 over → 60% · 20% · 20%
    fakeApi({ 'get /auth/me': { user: admin }, 'get /admin/stats': { ...stats, bookingsLastMonth: lastMonth } })
    renderApp('/admin')
    const bookings = await screen.findByRole('region', { name: 'Bookings in January 2026' })
    expect(within(bookings).getByText('Bookings starting in January, and where they stand now')).toBeInTheDocument()
    expect(within(bookings).getByText('Completed', { selector: '.admin-tile-title' }).parentElement).toHaveTextContent('December 2025: 60%')
    expect(within(bookings).getByText('Cancelled', { selector: '.admin-tile-title' }).parentElement).toHaveTextContent('December 2025: 20%')
    vi.useRealTimers()
  })

  it('finds a user and suspends them for some days, with a reason', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/users': (data, query) => ({ items: query.q === 'sara' || !query.q ? [sara] : [], total: 1 }),
      'post /admin/users/u3/status': () => ({ user: { ...sara, blocked: true, bookingBlockedUntil: '2026-11-30T10:00:00Z' } }),
    })
    renderApp('/admin/users')
    await userEvent.type(await screen.findByLabelText('Search'), 'sara')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/users', null, { status: 'all', q: 'sara', page: 1, limit: 30 })

    await userEvent.click(await screen.findByText('sara@x.test')) // anywhere on the row
    const panel = screen.getByRole('region', { name: 'Sara Mahmoud' })
    await userEvent.selectOptions(within(panel).getByLabelText('Action'), 'suspend')
    await userEvent.click(within(panel).getByRole('button', { name: 'Apply' }))
    expect(within(panel).getByText('Enter 1 to 365 days.')).toBeInTheDocument()
    expect(within(panel).getByText('Write the reason; the person sees it.')).toBeInTheDocument()

    await userEvent.type(within(panel).getByLabelText('For how many days?'), '14')
    await userEvent.type(within(panel).getByLabelText('Reason (the person sees it)'), 'Two no-shows.')
    await userEvent.click(within(panel).getByRole('button', { name: 'Apply' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/users/u3/status', { action: 'suspend', days: 14, strikes: null, reason: 'Two no-shows.' })
    expect((await screen.findAllByText(/Blocked until/)).length).toBeGreaterThan(0)
  })

  it('changes the strike count with − and +, with a reason, and warns that 4 starts the block', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/users': { items: [sara], total: 1 },
      'post /admin/users/u3/status': (body) => ({ user: { ...sara, strikes: body.strikes, blocked: true, bookingBlockedUntil: '2026-11-23T10:00:00Z' } }),
    })
    renderApp('/admin/users')
    await userEvent.click(await screen.findByText('sara@x.test'))
    const panel = screen.getByRole('region', { name: 'Sara Mahmoud' })
    await userEvent.selectOptions(within(panel).getByLabelText('Action'), 'strikes')
    const stepper = within(panel).getByRole('group', { name: 'New strike count' })
    expect(stepper).toHaveTextContent('2')

    await userEvent.click(within(panel).getByRole('button', { name: 'Apply' }))
    expect(within(panel).getByText('Choose a different number.')).toBeInTheDocument()

    await userEvent.click(within(stepper).getByRole('button', { name: 'One strike more' }))
    await userEvent.click(within(stepper).getByRole('button', { name: 'One strike more' }))
    expect(stepper).toHaveTextContent('4')
    expect(within(stepper).getByRole('button', { name: 'One strike more' })).toBeDisabled()
    expect(within(panel).getByText(/4 starts the 7-day booking block/)).toBeInTheDocument()

    await userEvent.type(within(panel).getByLabelText('Reason (the person sees it)'), 'Two more no-shows.')
    await userEvent.click(within(panel).getByRole('button', { name: 'Apply' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/users/u3/status', { action: 'strikes', days: null, strikes: 4, reason: 'Two more no-shows.' })
    expect((await screen.findAllByText(/Blocked until/)).length).toBeGreaterThan(0)
  })

  it('forgets the picked user when the tab changes, even if they are in the new list too', async () => {
    fakeApi({ 'get /auth/me': { user: admin }, 'get /admin/users': { items: [sara], total: 1 } })
    renderApp('/admin/users')
    await userEvent.click(await screen.findByText('sara@x.test'))
    expect(screen.getByRole('region', { name: 'Sara Mahmoud' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Blocked' }))
    expect(await screen.findByText('sara@x.test')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Sara Mahmoud' })).not.toBeInTheDocument()
  })

  it('"Show more" adds the next 30 users under the ones shown', async () => {
    const people = Array.from({ length: 35 }, (_, i) => ({ ...sara, id: `p${i + 1}`, fullName: `Person ${i + 1}`, email: `p${i + 1}@x.test` }))
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/users': (data, query) => ({ items: people.slice((query.page - 1) * 30, query.page * 30), total: 35 }),
    })
    renderApp('/admin/users')
    expect(await screen.findByText('p30@x.test')).toBeInTheDocument()
    expect(screen.queryByText('p31@x.test')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show more (5 more)' }))
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/users', null, { status: 'all', q: '', page: 2, limit: 30 })
    expect(await screen.findByText('p35@x.test')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Show more/ })).not.toBeInTheDocument()
  })

  it('listings: search, tabs and "Show more" ask the right pages; a failed page says so', async () => {
    const many = Array.from({ length: 31 }, (_, i) => ({ ...space, id: `s${i + 1}`, title: `Room ${i + 1}` }))
    let failNext = false
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/spaces': (data, query) => {
        if (failNext) throw Object.assign(new Error('Something went wrong.'), { status: 500, fields: {} })
        return { items: many.slice((query.page - 1) * 30, query.page * 30), total: 31 }
      },
    })
    renderApp('/admin/listings')
    expect(await screen.findByRole('button', { name: 'Room 30' })).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/spaces', null, { status: undefined, q: '', page: 1, limit: 30 })

    failNext = true
    await userEvent.click(screen.getByRole('button', { name: 'Show more (1 more)' }))
    expect(await screen.findByText('Something went wrong.')).toBeInTheDocument()
    failNext = false
    await userEvent.click(screen.getByRole('button', { name: 'Show more (1 more)' }))
    expect(await screen.findByRole('button', { name: 'Room 31' })).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong.')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Paused' }))
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/spaces', null, { status: 'paused', q: '', page: 1, limit: 30 })
    await userEvent.type(screen.getByLabelText('Search'), 'roof')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/spaces', null, { status: 'paused', q: 'roof', page: 1, limit: 30 })
  })

  it('asks before removing a listing, saying how many bookings are cancelled', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/spaces': { items: [space], total: 1 },
      'post /admin/spaces/s7/status': (body) => ({ space: { ...space, status: body.status, removedReason: body.reason, upcomingBookings: 0 } }),
    })
    renderApp('/admin/listings')
    await userEvent.click(await screen.findByRole('button', { name: 'Rooftop for events' }))
    const panel = screen.getByRole('region', { name: 'Rooftop for events' })
    await userEvent.selectOptions(within(panel).getByLabelText('Action'), 'removed')
    await userEvent.type(within(panel).getByLabelText('Reason (the owner sees it)'), 'Fake photos.')
    await userEvent.click(within(panel).getByRole('button', { name: 'Apply' }))
    expect(confirm).toHaveBeenCalledWith('Remove "Rooftop for events"? Its 2 upcoming bookings are cancelled and the renters are told. The owner can\'t publish it again.')
    expect(await within(panel).findByText('“Fake photos.”')).toBeInTheDocument()
  })

  it('shows a reported message and closes the report with a note', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/reports': { items: [report], total: 1 },
      'post /admin/reports/rep1/close': (body) => ({ report: { ...report, status: 'closed', adminNote: body.adminNote, closedAt: '2026-11-16T10:00:00Z' } }),
    })
    renderApp('/admin/reports')
    await screen.findByText('Spam or scam')
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/reports', null, { status: 'open', sort: 'newest', page: 1, limit: 30 })
    await userEvent.selectOptions(screen.getByLabelText('Order'), 'oldest')
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/reports', null, { status: 'open', sort: 'oldest', page: 1, limit: 30 })
    await userEvent.click(await screen.findByText('Spam or scam'))
    const panel = screen.getByRole('region', { name: 'Report' })
    expect(within(panel).getByText('Pay me outside the app.')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Open it' })).toHaveAttribute('href', '/users/u6')
    // who reported whom, with their roles
    expect(within(panel).getByText('Against').nextElementSibling).toHaveTextContent('Rebaz Kareem (Space owner) · wrote the message')
    expect(within(panel).getByText('By').nextElementSibling).toHaveTextContent('Shilan Ahmed (Renter)')
    // a message report: two tabs, the person's first
    expect(within(panel).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Act on Rebaz Kareem', 'Close without acting'])
    expect(within(panel).getByRole('tab', { name: 'Act on Rebaz Kareem' })).toHaveAttribute('aria-selected', 'true')
    expect(within(panel).getByRole('tabpanel')).toHaveTextContent('Rebaz Kareem (Space owner) · strikes 1 · active')

    await userEvent.click(within(panel).getByRole('tab', { name: 'Close without acting' }))
    await userEvent.click(within(panel).getByRole('button', { name: 'Close the report' }))
    expect(within(panel).getByText('Write why nothing needs doing.')).toBeInTheDocument()
    await userEvent.type(within(panel).getByLabelText('Note (why nothing needs doing)'), 'A normal question about payment.')
    await userEvent.click(within(panel).getByRole('button', { name: 'Close the report' }))
    expect(await screen.findByText(/A normal question about payment/)).toBeInTheDocument()
  })

  it('acts on the reported person from the report, which then closes itself with what was done', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/reports': { items: [report], total: 1 },
      'post /admin/users/u6/status': () => ({ user: { ...report.reportedUser, blocked: true, bookingBlockedUntil: '2026-11-23T10:00:00Z' } }),
      'post /admin/reports/rep1/close': (body) => ({ report: { ...report, status: 'closed', adminNote: body.adminNote, closedAt: '2026-11-16T10:00:00Z' } }),
    })
    renderApp('/admin/reports')
    await userEvent.click(await screen.findByText('Spam or scam'))
    const panel = screen.getByRole('region', { name: 'Report' })
    await userEvent.selectOptions(within(panel).getByLabelText('Action'), 'suspend')
    await userEvent.type(within(panel).getByLabelText('For how many days?'), '7')
    await userEvent.type(within(panel).getByLabelText('Reason (the person sees it)'), 'Asked for payment outside the app.')
    await userEvent.click(within(panel).getByRole('button', { name: 'Apply' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/users/u6/status', { action: 'suspend', days: 7, strikes: null, reason: 'Asked for payment outside the app.' })
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/reports/rep1/close', { adminNote: 'Suspended Rebaz Kareem for 7 days: Asked for payment outside the app.' })
    expect(await within(panel).findByText(/Closed .*Suspended Rebaz Kareem for 7 days/)).toBeInTheDocument()
  })

  it('reports: "Show more" adds the next page; if acting works but closing fails, it says so', async () => {
    const many = Array.from({ length: 31 }, (_, i) => ({ ...report, id: `rep${i + 1}`, target: { ...report.target, label: `Message ${i + 1}` } }))
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/reports': (data, query) => ({ items: many.slice((query.page - 1) * 30, query.page * 30), total: 31 }),
      'post /admin/users/u6/status': () => ({ user: { ...report.reportedUser, strikes: 2 } }),
      'post /admin/reports/rep31/close': () => {
        throw Object.assign(new Error('Something went wrong.'), { status: 500, fields: {} })
      },
    })
    renderApp('/admin/reports')
    expect(await screen.findByText('Message: Message 30')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show more (1 more)' }))
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/reports', null, { status: 'open', sort: 'newest', page: 2, limit: 30 })

    await userEvent.click(await screen.findByText('Message: Message 31'))
    const panel = screen.getByRole('region', { name: 'Report' })
    await userEvent.selectOptions(within(panel).getByLabelText('Action'), 'strikes')
    await userEvent.click(within(panel).getByRole('button', { name: 'One strike more' }))
    await userEvent.type(within(panel).getByLabelText('Reason (the person sees it)'), 'Scam message.')
    await userEvent.click(within(panel).getByRole('button', { name: 'Apply' }))
    expect(await within(panel).findByText("It was done, but the report didn't close: Something went wrong.")).toBeInTheDocument()
    expect(within(panel).getByRole('tabpanel')).toHaveTextContent('strikes 2') // the person shows the change
  })

  it('a reported space can be acted on as a space, or through its owner', async () => {
    const spaceReport = { ...report, id: 'rep2', targetType: 'space', targetId: 's7', target: { label: 'Rooftop for events', link: '/spaces/s7', excerpt: null }, reportedSpace: space }
    fakeApi({ 'get /auth/me': { user: admin }, 'get /admin/reports': { items: [spaceReport], total: 1 } })
    renderApp('/admin/reports')
    await userEvent.click(await screen.findByText('Spam or scam'))
    const panel = screen.getByRole('region', { name: 'Report' })
    expect(within(panel).getByText('Against').nextElementSibling).toHaveTextContent("Rebaz Kareem (Space owner) · the space's owner")
    // three tabs, the space first; one form shown at a time
    expect(within(panel).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Act on the space', 'Act on Rebaz Kareem', 'Close without acting'])
    expect(within(panel).getByRole('tabpanel')).toHaveTextContent('Reason (the owner sees it)')
    await userEvent.click(within(panel).getByRole('tab', { name: 'Act on Rebaz Kareem' }))
    expect(within(panel).getByRole('tabpanel')).toHaveTextContent('Reason (the person sees it)')
    expect(within(panel).getByRole('tabpanel')).not.toHaveTextContent('the owner sees it')
  })
})
