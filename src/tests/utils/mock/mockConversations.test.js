import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import apiCall from '../../../utils/apiCall'
import { fakeSocket } from '../../../utils/mock/fakeSocket'
import { REPLY_DELAY, db } from '../../../utils/mock/mockConversations'
import { findMockRoute } from '../../../utils/mock/mockRoutes'

// The conversation mock reads the user (and real spaces) through apiCall; fake those here.
vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const user = { id: 'me-1', emailVerified: true }
const realSpace = { id: 'real-1', title: 'Real room', photos: [], owner: { id: 'owner-9', fullName: 'Hana Rauf', profilePhotoUrl: null } }
function realBackend(me = user) {
  apiCall.mockImplementation(async (method, url) => {
    if (url === '/auth/me') return { user: me }
    if (url === '/spaces/real-1') return { space: realSpace }
    throw new Error(`unexpected ${url}`)
  })
}

const start = structuredClone(db.conversations)
beforeEach(() => {
  db.conversations.splice(0, db.conversations.length, ...structuredClone(start))
  realBackend()
})
afterEach(() => {
  vi.useRealTimers()
  fakeSocket.disconnect()
})

function call(method, url, query, body) {
  const route = findMockRoute(method, url)
  if (!route) throw new Error(`No mock route for ${method} ${url}`)
  return route(query, body)
}

describe('mock conversations', () => {
  it('lists the newest first, with the last message and unread counts', async () => {
    const { items, total } = await call('get', '/conversations')
    expect(total).toBe(8)
    expect(items[0].otherPerson.fullName).toBe('Sara Mahmoud') // the latest message
    expect(items[0]).toMatchObject({ myRole: 'owner', unreadCount: 2, lastMessage: { senderId: 'mock-user-3' } })
    expect(items.find((c) => c.otherPerson.fullName === 'Shilan Ahmed').lastMessage.senderId).toBe('me-1')
    expect(items[0].otherPerson.phone).toBeUndefined()
    expect(await call('get', '/conversations/unread-count')).toEqual({ count: 4 })
  })

  it('finds the existing conversation about a space, or starts one (fake or real space)', async () => {
    const existing = await call('post', '/conversations', {}, { spaceId: 'mock-space-1' })
    expect(existing.conversation.id).toBe('mock-conversation-1')
    const fresh = await call('post', '/conversations', {}, { spaceId: 'real-1' })
    expect(fresh.conversation).toMatchObject({ myRole: 'renter', otherPerson: { fullName: 'Hana Rauf' }, lastMessage: null })
    expect((await call('post', '/conversations', {}, { spaceId: 'real-1' })).conversation.id).toBe(fresh.conversation.id)
  })

  it("refuses your own space, an unconfirmed email, and owners writing to people who didn't book", async () => {
    await expect(call('post', '/conversations', {}, { spaceId: 'mock-space-3' })).rejects.toMatchObject({ status: 400 }) // a fake space of yours
    await expect(call('post', '/conversations', {}, { spaceId: 'mock-space-3', renterId: 'nobody' })).rejects.toMatchObject({ status: 403 })
    const owner = await call('post', '/conversations', {}, { spaceId: 'mock-space-3', renterId: 'mock-user-3' }) // Sara booked it
    expect(owner.conversation.id).toBe('mock-conversation-3')
    realBackend({ ...user, emailVerified: false })
    await expect(call('post', '/conversations', {}, { spaceId: 'real-1' })).rejects.toMatchObject({ status: 403 })
  })

  it('pages the messages 30 at a time, oldest first', async () => {
    const conversation = db.conversations[0]
    conversation.messages = Array.from({ length: 35 }, (_, i) => ({ id: `m${i}`, from: 'them', body: `Message ${i}`, createdAt: new Date(i * 60000).toISOString() }))
    const latest = await call('get', `/conversations/${conversation.id}/messages`)
    expect(latest.items).toHaveLength(30)
    expect(latest.items[0].body).toBe('Message 5')
    expect(latest.hasMore).toBe(true)
    const earlier = await call('get', `/conversations/${conversation.id}/messages`, { before: 'm5' })
    expect(earlier.items.map((m) => m.body)).toEqual(['Message 0', 'Message 1', 'Message 2', 'Message 3', 'Message 4'])
    expect(earlier.hasMore).toBe(false)
  })

  it('sends a message live, and the fake other person answers 2 s later', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const events = []
    fakeSocket.onAny((event, data) => events.push([event, data]))
    const { message } = await call('post', '/conversations/mock-conversation-1/messages', {}, { body: '  Is there Wi-Fi? ' })
    expect(message).toMatchObject({ body: 'Is there Wi-Fi?', senderId: 'me-1', conversationId: 'mock-conversation-1' })
    expect(events).toEqual([['message:new', { conversationId: 'mock-conversation-1', message }]])

    vi.advanceTimersByTime(REPLY_DELAY)
    expect(events[1][1].message.senderId).toBe('mock-user-1') // Shilan
    expect(await call('get', '/conversations/unread-count')).toEqual({ count: 5 })
    await call('post', '/conversations/mock-conversation-1/read')
    expect(await call('get', '/conversations/unread-count')).toEqual({ count: 4 })
  })

  it('refuses an empty or too long message, and an unknown conversation', async () => {
    await expect(call('post', '/conversations/mock-conversation-1/messages', {}, { body: '  ' })).rejects.toMatchObject({ status: 400, fields: { body: 'Write a message first.' } })
    await expect(call('post', '/conversations/mock-conversation-1/messages', {}, { body: 'x'.repeat(2001) })).rejects.toMatchObject({ status: 400 })
    await expect(call('get', '/conversations/nope')).rejects.toMatchObject({ status: 404 })
  })
})
