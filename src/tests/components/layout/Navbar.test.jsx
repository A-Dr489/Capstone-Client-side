import { describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, emitSocket, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

// The links inside the main navigation, by their text.
async function navLinkNames() {
  const nav = await screen.findByRole('navigation', { name: 'Main' })
  await within(nav).findByRole('button', { name: 'Account menu' })
  return within(nav).getAllByRole('link').map((link) => link.getAttribute('aria-label') || link.textContent)
}

describe('Navbar', () => {
  it('shows a renter "List your space" and "My bookings", but no Admin link', async () => {
    fakeApi({ 'get /auth/me': { user: renter } })
    renderApp('/')
    const names = await navLinkNames()
    expect(names).toEqual(expect.arrayContaining(['List your space', 'My bookings', 'Your profile']))
    expect(names).not.toContain('Host dashboard')
    expect(names).not.toContain('Admin')
    expect(names).not.toContain('Log in')
  })

  it('shows an owner "Host dashboard" instead of "List your space"', async () => {
    fakeApi({ 'get /auth/me': { user: owner } })
    renderApp('/')
    const names = await navLinkNames()
    expect(names).toContain('Host dashboard')
    expect(names).not.toContain('List your space')
  })

  it('shows an admin the Admin link', async () => {
    fakeApi({ 'get /auth/me': { user: admin } })
    renderApp('/')
    expect(await navLinkNames()).toContain('Admin')
  })

  it('shows the unread messages count, and counts again on a new message or after reading', async () => {
    let count = 2
    fakeApi({ 'get /auth/me': { user: renter }, 'get /conversations/unread-count': () => ({ count }) })
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Messages, 2 unread' })).toBeInTheDocument()

    count = 3
    emitSocket('message:new', { conversationId: 'c1', message: { id: 'm1', senderId: 'someone-else', body: 'Hi' } })
    expect(await screen.findByRole('link', { name: 'Messages, 3 unread' })).toBeInTheDocument()

    count = 0
    act(() => window.dispatchEvent(new Event('roombnb:messages-read')))
    expect(await screen.findByRole('link', { name: 'Messages' })).toBeInTheDocument()
  })

  it("doesn't count a message in the chat that is open on screen", async () => {
    const chat = {
      id: 'c1', myRole: 'renter', space: { id: 's1', title: 'Room', coverPhotoUrl: null },
      otherPerson: { id: 'u7', fullName: 'Shilan Ahmed', profilePhotoUrl: null }, lastMessage: null, unreadCount: 0, updatedAt: '2030-01-07T15:00:00Z',
    }
    fakeApi({
      'get /auth/me': { user: renter },
      'get /conversations/unread-count': { count: 0 },
      'get /conversations': { items: [chat], total: 1 },
      'get /conversations/c1': { conversation: chat },
      'get /conversations/c1/messages': { items: [], hasMore: false },
      'post /conversations/c1/read': { conversation: chat },
    })
    renderApp('/messages/c1')
    await screen.findByText('Say hello, or ask your question.')
    await waitFor(() => expect(apiCall).toHaveBeenCalledWith('post', '/conversations/c1/read'))
    const counts = () => apiCall.mock.calls.filter(([, u]) => u === '/conversations/unread-count').length
    const before = counts()

    emitSocket('message:new', { conversationId: 'c1', message: { id: 'm1', conversationId: 'c1', senderId: 'u7', body: 'Hi', createdAt: '2030-01-07T15:01:00Z' } })
    expect(counts()).toBe(before) // not counted when it arrives…
    // …only again after the page marked it read (which answers the same number)
    await waitFor(() => expect(counts()).toBe(before + 1))
    expect(screen.getByRole('link', { name: 'Messages' })).toBeInTheDocument()
  })

  it('opens the account menu with the user name and logs out', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'post /auth/logout': { ok: true } })
    renderApp('/')
    const avatarButton = await screen.findByRole('button', { name: 'Account menu' })
    await userEvent.click(avatarButton)
    expect(avatarButton).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Dara Kamal')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))

    expect(apiCall).toHaveBeenCalledWith('post', '/auth/logout')
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
  })
})
