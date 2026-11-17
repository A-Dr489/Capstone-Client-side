import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const steps = Object.fromEntries(['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out'].map((s) => [s, { renter: null, owner: null }]))
const renterP = { id: 'r1', fullName: 'Sara Mahmoud', profilePhotoUrl: null }
const ownerP = { id: 'o1', fullName: 'Karwan Omer', profilePhotoUrl: null }
const dispute = (extra) => ({
  id: 'd1', bookingId: 'b1', status: 'under_review', kind: 'deposit', openedBy: 'renter', myRole: 'admin',
  openedAt: '2026-11-15T10:00:00Z', statement: { text: 'He kept my deposit.', photos: [], at: '2026-11-15T10:00:00Z' },
  reply: { text: 'The table was scratched.', photos: [], at: '2026-11-15T12:00:00Z' }, replyDueAt: '2026-11-17T10:00:00Z', resolution: null,
  booking: { id: 'b1', status: 'completed', startAt: '2026-11-14T14:00:00Z', endAt: '2026-11-14T16:00:00Z', space: { id: 's1', title: 'Meeting room' } },
  renter: renterP, owner: ownerP,
  ...extra,
})
const fullBooking = {
  id: 'b1', status: 'completed', startAt: '2026-11-14T14:00:00Z', endAt: '2026-11-14T16:00:00Z', totalPriceIqd: 30000, depositIqd: 20000,
  depositKept: { reason: 'A scratch on the table.', at: '2026-11-14T15:50:00Z' }, space: { id: 's1', title: 'Meeting room' },
  confirmations: { ...steps, check_in: { renter: '2026-11-14T13:55:00Z', owner: '2026-11-14T13:56:00Z' } },
}

describe('admin disputes (Phase 4.B)', () => {
  it('lists the disputes to decide, and switches tabs', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/disputes': (data, query) => ({ items: query.status === 'under_review' ? [dispute()] : [], total: query.status === 'under_review' ? 1 : 0 }),
    })
    renderApp('/admin/disputes')
    expect(await screen.findByText('Meeting room')).toBeInTheDocument()
    expect(screen.getByText('Sara Mahmoud (renter)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Disputes' })).toBeInTheDocument() // the sidebar
    await userEvent.click(screen.getByRole('tab', { name: 'Resolved' }))
    expect(await screen.findByText('Nothing here.')).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/disputes', null, { status: 'resolved', sort: 'newest', page: 1, limit: 20 })
  })

  it('orders oldest first to decide, lets the admin flip it, and a new tab goes back to its own default', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/disputes': (data, query) => ({ items: [dispute({ id: `d-${query.sort}-${query.page}` })], total: 2 }),
    })
    renderApp('/admin/disputes')
    expect(await screen.findByText('Meeting room')).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/disputes', null, { status: 'under_review', sort: 'oldest', page: 1, limit: 20 })
    expect(screen.getByLabelText('Order')).toHaveValue('oldest')

    await userEvent.selectOptions(screen.getByLabelText('Order'), 'newest')
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/disputes', null, { status: 'under_review', sort: 'newest', page: 1, limit: 20 })
    await screen.findByText('Meeting room')
    await userEvent.click(screen.getByRole('button', { name: 'Show more' })) // the next page keeps the order
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/disputes', null, { status: 'under_review', sort: 'newest', page: 2, limit: 20 })

    await userEvent.click(screen.getByRole('tab', { name: 'Waiting for a reply' }))
    expect(apiCall).toHaveBeenCalledWith('get', '/admin/disputes', null, { status: 'awaiting_response', sort: 'oldest', page: 1, limit: 20 })
  })

  it('opens a dispute when anywhere on its row is clicked', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/disputes': { items: [dispute()], total: 1 },
      'get /admin/disputes/d1': { dispute: dispute(), booking: fullBooking, messages: [] },
    })
    renderApp('/admin/disputes')
    await userEvent.click(await screen.findByText('Sara Mahmoud (renter)')) // not the date link
    expect(await screen.findByText('He kept my deposit.')).toBeInTheDocument()
  })

  it('shows both sides, the evidence and the chat, then resolves with a suspension (no money)', async () => {
    fakeApi({
      'get /auth/me': { user: admin },
      'get /admin/disputes/d1': { dispute: dispute(), booking: fullBooking, messages: [{ id: 'm1', senderId: 'r1', body: 'The scratch was already there.', createdAt: '2026-11-14T15:00:00Z' }] },
      'post /admin/disputes/d1/resolve': (body) => ({ dispute: dispute({ status: 'resolved', resolution: { ...body, at: '2026-11-16T10:00:00Z' } }) }),
    })
    renderApp('/admin/disputes/d1')
    expect(await screen.findByText('He kept my deposit.')).toBeInTheDocument()
    expect(screen.getByText('The table was scratched.')).toBeInTheDocument()
    expect(screen.getByText('The scratch was already there.')).toBeInTheDocument()
    expect(screen.getByText(/A scratch on the table/)).toBeInTheDocument()

    expect(screen.queryByLabelText(/Amount/)).not.toBeInTheDocument() // the admin has no power over money

    await userEvent.selectOptions(screen.getByLabelText('Action'), 'suspend')
    await userEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    expect(screen.getByText('Write the decision both people will read.')).toBeInTheDocument()
    expect(screen.getByText('Choose who it applies to.')).toBeInTheDocument()
    expect(screen.getByText('Enter 1 to 365 days.')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Decision (both people read this)'), 'The deposit was kept unfairly.')
    await userEvent.selectOptions(screen.getByLabelText('Who'), 'owner')
    await userEvent.type(screen.getByLabelText('For how many days?'), '14')
    await userEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/disputes/d1/resolve', { decision: 'The deposit was kept unfairly.', action: 'suspend', target: 'owner', suspendDays: 14 })
    expect(await screen.findByText("Karwan Omer (the owner) can't book or take bookings for 14 days.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument()
  })

  it('shows the chat as bubbles, renter and owner apart, the newest 30 first, then earlier ones on request', async () => {
    const at = (n) => new Date(Date.UTC(2026, 10, 14, 8, 0) + n * 60000).toISOString()
    const messages = Array.from({ length: 35 }, (_, i) => ({
      id: `m${i}`, senderId: i % 2 ? 'o1' : 'r1', body: i === 34 ? 'x'.repeat(300) : `Message ${i}`, createdAt: at(i),
    }))
    fakeApi({ 'get /auth/me': { user: admin }, 'get /admin/disputes/d1': { dispute: dispute(), booking: fullBooking, messages } })
    renderApp('/admin/disputes/d1')
    expect(await screen.findByText('Renter: Sara Mahmoud')).toBeInTheDocument()
    expect(screen.getByText('Owner: Karwan Omer')).toBeInTheDocument()
    expect(screen.queryByText('Message 4')).not.toBeInTheDocument() // only the newest 30
    expect(screen.getByText('Message 5').closest('.admin-chat-bubble')).toHaveClass('admin-chat-owner')
    expect(screen.getByText('Message 6').closest('.admin-chat-bubble')).toHaveClass('admin-chat-renter')

    await userEvent.click(screen.getByRole('button', { name: 'Show earlier messages (5 more)' }))
    expect(screen.getByText('Message 0')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Show earlier messages/ })).not.toBeInTheDocument()
  })

  it('asks before a ban', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fakeApi({ 'get /auth/me': { user: admin }, 'get /admin/disputes/d1': { dispute: dispute(), booking: fullBooking, messages: [] } })
    renderApp('/admin/disputes/d1')
    await userEvent.type(await screen.findByLabelText('Decision (both people read this)'), 'Threatened the owner.')
    await userEvent.selectOptions(screen.getByLabelText('Action'), 'ban')
    await userEvent.selectOptions(screen.getByLabelText('Who'), 'renter')
    await userEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    expect(confirm).toHaveBeenCalledWith("Ban Sara Mahmoud? They won't be able to log in again.")
    expect(apiCall.mock.calls.some(([m]) => m === 'post')).toBe(false)
  })
})
