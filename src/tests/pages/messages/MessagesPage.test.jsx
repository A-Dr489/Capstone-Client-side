import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, emitSocket, fakeApi, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const me = renter.id
const shilan = { id: 'u7', fullName: 'Shilan Ahmed', profilePhotoUrl: null }
const karwan = { id: 'u8', fullName: 'Karwan Omer', profilePhotoUrl: null }

function conversation(id, other, extra) {
  return {
    id, myRole: 'renter', space: { id: `s-${id}`, title: `Room of ${other.fullName}`, coverPhotoUrl: null }, otherPerson: other,
    lastMessage: { body: 'Hello', createdAt: '2030-01-07T15:00:00Z', senderId: other.id }, unreadCount: 0, updatedAt: '2030-01-07T15:00:00Z',
    ...extra,
  }
}
const c1 = conversation('c1', shilan, { lastMessage: { body: 'See you then', createdAt: '2030-01-07T15:00:00Z', senderId: me } })
const c2 = conversation('c2', karwan, { unreadCount: 2 })
const msg = (id, senderId, body, createdAt = '2030-01-07T15:00:00Z') => ({ id, conversationId: 'c1', senderId, body, createdAt })

function answers(more = {}) {
  fakeApi({
    'get /auth/me': { user: renter },
    'get /conversations': { items: [c1, c2], total: 2 },
    'get /conversations/unread-count': { count: 2 },
    'get /conversations/c1': { conversation: c1 },
    'get /conversations/c1/messages': (data, query) =>
      query && query.before ? { items: [msg('m0', shilan.id, 'An old one')], hasMore: false } : { items: [msg('m1', shilan.id, 'Hi! <b>Welcome</b>'), msg('m2', me, 'Thanks')], hasMore: true },
    'post /conversations/c1/read': { conversation: c1 },
    'post /conversations/c1/messages': (data) => ({ message: msg('m3', me, data.body, '2030-01-07T15:10:00Z') }),
    ...more,
  })
}

describe('MessagesPage', () => {
  it('lists the conversations with their last message and unread count', async () => {
    answers()
    renderApp('/messages')
    const list = await screen.findByRole('region', { name: 'Conversations' })
    const first = await within(list).findByRole('link', { name: /Shilan Ahmed/ })
    expect(first).toHaveAttribute('href', '/messages/c1')
    expect(within(first).getByText('You: See you then')).toBeInTheDocument()
    expect(within(list).getByLabelText('2 unread')).toBeInTheDocument()
    expect(screen.getByText('Choose a conversation.')).toBeInTheDocument()
  })

  it('"Show more conversations" adds the next 20', async () => {
    const all = Array.from({ length: 23 }, (_, i) => conversation(`c${i + 1}`, { id: `u${i + 1}`, fullName: `Person ${i + 1}`, profilePhotoUrl: null }))
    answers({ 'get /conversations': (data, query) => ({ items: all.slice((query.page - 1) * 20, query.page * 20), total: 23 }) })
    renderApp('/messages')
    const list = await screen.findByRole('region', { name: 'Conversations' })
    await within(list).findByRole('link', { name: /Person 20/ })
    expect(apiCall).toHaveBeenCalledWith('get', '/conversations', null, { page: 1, limit: 20 })
    await userEvent.click(within(list).getByRole('button', { name: 'Show more conversations' }))
    expect(await within(list).findByRole('link', { name: /Person 23/ })).toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: 'Show more conversations' })).not.toBeInTheDocument()
  })

  it('says when there are no conversations', async () => {
    answers({ 'get /conversations': { items: [], total: 0 } })
    renderApp('/messages')
    expect(await screen.findByText(/No messages yet/)).toBeInTheDocument()
  })

  it('opens a conversation as plain text, marks it read, and sends with Enter', async () => {
    answers()
    renderApp('/messages/c1')
    const chat = await screen.findByRole('region', { name: 'Chat' })
    expect(await within(chat).findByText('Hi! <b>Welcome</b>')).toBeInTheDocument() // not turned into HTML
    expect(within(chat).getByRole('link', { name: 'Room of Shilan Ahmed' })).toHaveAttribute('href', '/spaces/s-c1')
    await waitFor(() => expect(apiCall).toHaveBeenCalledWith('post', '/conversations/c1/read'))

    await userEvent.type(screen.getByLabelText('Your message'), '  Is there parking?{Enter}')
    expect(await within(chat).findByText('Is there parking?')).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('post', '/conversations/c1/messages', { body: 'Is there parking?' })
    expect(screen.getByLabelText('Your message')).toHaveValue('')
  })

  it('loads earlier messages', async () => {
    answers()
    renderApp('/messages/c1')
    await userEvent.click(await screen.findByRole('button', { name: 'Show earlier messages' }))
    expect(await screen.findByText('An old one')).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('get', '/conversations/c1/messages', null, { before: 'm1' })
    expect(screen.queryByRole('button', { name: 'Show earlier messages' })).not.toBeInTheDocument()
  })

  it('shows live messages: in the open chat, and as a new unread count in the list', async () => {
    answers()
    renderApp('/messages/c1')
    const chat = await screen.findByRole('region', { name: 'Chat' })
    await within(chat).findByText('Thanks')
    const readCalls = () => apiCall.mock.calls.filter(([m, u]) => m === 'post' && u === '/conversations/c1/read').length
    const before = readCalls()

    emitSocket('message:new', { conversationId: 'c1', message: msg('m9', shilan.id, 'Yes, behind the building') })
    expect(within(chat).getByText('Yes, behind the building')).toBeInTheDocument()
    await waitFor(() => expect(readCalls()).toBe(before + 1)) // read straight away

    emitSocket('message:new', { conversationId: 'c2', message: { ...msg('m10', karwan.id, 'Any news?'), conversationId: 'c2' } })
    const list = screen.getByRole('region', { name: 'Conversations' })
    expect(within(list).getByLabelText('3 unread')).toBeInTheDocument()
    expect(within(list).getAllByRole('link')[0]).toHaveTextContent('Karwan Omer') // moved to the top
  })

  it("shows the backend's reason when a message can't be sent", async () => {
    answers({
      'post /conversations/c1/messages': () => {
        throw backendError(400, 'Please correct the highlighted fields', { body: 'Use at most 2,000 characters.' })
      },
    })
    renderApp('/messages/c1')
    await userEvent.type(await screen.findByLabelText('Your message'), 'Hello')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Use at most 2,000 characters.')).toBeInTheDocument()
  })
})
