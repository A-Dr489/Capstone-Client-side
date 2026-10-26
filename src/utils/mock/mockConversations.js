import apiCall from '../apiCall'
import { serverEmit } from './fakeSocket'
import { OWNERS, RENTERS, SPACES, db as bookingsDb } from './mockBookings'
import { fail } from './mockRoutes'

// TEMPORARY fake conversations for Phase 3.C (PLAN.md), until the backend builds /conversations.
// Kept in memory: a refresh brings back the starting data.
// One conversation per renter and space. After you send a message, the fake other person
// answers REPLY_DELAY later, through the fake socket (your choice: fake live events).

export const REPLY_DELAY = 2000
const MINUTE = 60000
const ago = (minutes) => new Date(Date.now() - minutes * MINUTE).toISOString()
const card = (space) => ({ id: space.id, title: space.title, coverPhotoUrl: space.coverPhotoUrl })
const person = (p) => ({ id: p.id, fullName: p.fullName, profilePhotoUrl: p.profilePhotoUrl }) // never a phone

let counter = 0
// A stored message: `from` is 'me' (the logged-in person) or 'them'.
function message(from, body, createdAt) {
  counter += 1
  return { id: `mock-message-${counter}`, from, body, createdAt }
}

// More fake people and spaces, only for conversations (no bookings).
const PEOPLE = {
  hana: { id: 'mock-user-7', fullName: 'Hana Rauf', profilePhotoUrl: null },
  goran: { id: 'mock-user-8', fullName: 'Goran Saeed', profilePhotoUrl: null },
  zhilwan: { id: 'mock-user-9', fullName: 'Zhilwan Kamal', profilePhotoUrl: null },
  avin: { id: 'mock-user-10', fullName: 'Avin Jalal', profilePhotoUrl: null },
}
const MORE_SPACES = {
  studio: { id: 'mock-space-5', title: 'Photo studio with lights', coverPhotoUrl: null },
  hall: { id: 'mock-space-6', title: 'Small event hall in Erbil', coverPhotoUrl: null },
}

// A long back-and-forth (36 messages), to see scrolling and "Show earlier messages".
function longChat() {
  const lines = [
    ['me', 'Hi Goran, is the studio free on Saturday morning?'],
    ['them', 'Hi! Yes, from 9:00 until 13:00.'],
    ['me', 'Great. Do you have a white background?'],
    ['them', 'White, grey and black, all three.'],
    ['me', 'And softboxes?'],
    ['them', 'Two softboxes and one ring light.'],
  ]
  return Array.from({ length: 36 }, (_, i) => {
    const [from, body] = lines[i % lines.length]
    return message(from, i < lines.length ? body : `${body} (${Math.floor(i / lines.length) + 1})`, ago(900 - i * 5))
  })
}

// `role` is your side: 'renter' (you asked about their space) or 'owner' (a renter of your space).
// `unread` counts their messages you haven't read.
export const db = {
  conversations: [
    {
      id: 'mock-conversation-1', role: 'renter', space: card(SPACES.study), other: person(OWNERS.shilan), unread: 0,
      createdAt: ago(3000),
      messages: [
        message('me', 'Hi! Is there a whiteboard in the room?', ago(2900)),
        message('them', 'Yes, a big one, and markers too.', ago(2880)),
        message('me', 'Great, see you then.', ago(2870)),
      ],
    },
    {
      id: 'mock-conversation-2', role: 'renter', space: card(SPACES.meeting), other: person(OWNERS.karwan), unread: 1,
      createdAt: ago(200),
      messages: [message('them', 'Hi, just so you know: the parking is behind the building.', ago(180))],
    },
    {
      id: 'mock-conversation-3', role: 'owner', space: card(SPACES.workshop), other: person(RENTERS.sara), unread: 2,
      createdAt: ago(60),
      messages: [
        message('them', 'Hello! Can we bring our own clay and tools?', ago(45)),
        message('them', 'Also, is there a sink in the room?', ago(40)),
      ],
    },
    {
      id: 'mock-conversation-4', role: 'owner', space: card(SPACES.podcast), other: person(RENTERS.rebaz), unread: 0,
      createdAt: ago(1500),
      messages: [
        message('me', 'Your booking is confirmed, see you then!', ago(1440)),
        message('them', 'Thanks!', ago(1430)),
      ],
    },
    {
      id: 'mock-conversation-5', role: 'renter', space: card(MORE_SPACES.studio), other: person(PEOPLE.goran), unread: 0,
      createdAt: ago(1000),
      messages: longChat(),
    },
    {
      id: 'mock-conversation-6', role: 'renter', space: card(MORE_SPACES.hall), other: person(PEOPLE.hana), unread: 1,
      createdAt: ago(400),
      messages: [
        message('me', 'Hello, can the hall fit 40 people seated?', ago(380)),
        message('them', 'Yes, 40 seated or 60 standing. Chairs are included.\nTables cost extra, 5,000 IQD each.', ago(300)),
      ],
    },
    {
      id: 'mock-conversation-7', role: 'owner', space: card(SPACES.workshop), other: person(PEOPLE.zhilwan), unread: 0,
      createdAt: ago(4400),
      messages: [
        message('them', 'Is the workshop room good for a sewing class of 8 people?', ago(4380)),
        message('me', 'Yes, there are 4 big tables and plenty of sockets.', ago(4300)),
        message('them', 'Perfect, I will book it next week.', ago(4290)),
      ],
    },
    {
      id: 'mock-conversation-8', role: 'owner', space: card(SPACES.podcast), other: person(PEOPLE.avin), unread: 0,
      createdAt: ago(7300),
      messages: [message('me', 'Hi Avin, did you forget your headphones in the studio? I kept them for you.', ago(7200))],
    },
  ],
}

// What the fake other person says, in turn.
const REPLIES = [
  "Thanks for your message! I'll check and get back to you.",
  'Sure, that works for me.',
  'Yes, no problem.',
  'Good question. Let me look into it.',
]
let nextReply = 0

// ---------- the endpoints ----------

// GET /conversations?page=&limit=   the newest activity first
export async function list(params, query) {
  const { user } = await apiCall('get', '/auth/me')
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(50, Number(query.limit) || 20)
  const all = db.conversations.map((c) => answer(c, user.id)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return { items: all.slice((page - 1) * limit, page * limit), total: all.length }
}

// GET /conversations/unread-count
export function unreadCount() {
  return { count: db.conversations.reduce((sum, c) => sum + c.unread, 0) }
}

// POST /conversations  { spaceId }  (a renter asks about a space)
//                      { spaceId, renterId }  (an owner writes to someone who booked their space)
// Answers the existing conversation if there is one.
export async function create(params, query, body) {
  const { user } = await apiCall('get', '/auth/me')
  if (!user.emailVerified) fail(403, 'Confirm your email address before sending messages.')

  let role, space, other
  if (body.renterId) {
    const booking = bookingsDb.bookings.find((b) => b.role === 'owner' && b.space.id === body.spaceId && b.renter.id === body.renterId)
    if (!booking) fail(403, 'You can only message people who booked or requested your space.')
    ;[role, space, other] = ['owner', card(booking.space), person(booking.renter)]
  } else {
    // A fake space (from the fake bookings) or a real one (read from the backend).
    const booking = bookingsDb.bookings.find((b) => b.space.id === body.spaceId)
    if (booking) {
      if (booking.role === 'owner') fail(400, "This is your space, so you can't message yourself.")
      ;[space, other] = [card(booking.space), person(booking.owner)]
    } else {
      const { space: real } = await apiCall('get', `/spaces/${body.spaceId}`)
      if (real.owner.id === user.id) fail(400, "This is your space, so you can't message yourself.")
      space = { id: real.id, title: real.title, coverPhotoUrl: real.photos[0] ? real.photos[0].url : null }
      other = person(real.owner)
    }
    role = 'renter'
  }

  let conversation = db.conversations.find((c) => c.role === role && c.space.id === space.id && c.other.id === other.id)
  if (!conversation) {
    conversation = { id: `mock-conversation-${Date.now()}`, role, space, other, unread: 0, createdAt: new Date().toISOString(), messages: [] }
    db.conversations.push(conversation)
  }
  return { conversation: answer(conversation, user.id) }
}

// GET /conversations/:id
export async function details({ id }) {
  const { user } = await apiCall('get', '/auth/me')
  return { conversation: answer(findConversation(id), user.id) }
}

// GET /conversations/:id/messages?before=<messageId>   30 at a time, oldest first
export async function messages({ id }, query) {
  const { user } = await apiCall('get', '/auth/me')
  const conversation = findConversation(id)
  const end = query.before ? conversation.messages.findIndex((m) => m.id === query.before) : conversation.messages.length
  if (end < 0) fail(400, 'Please correct the highlighted fields', { before: 'Unknown message' })
  const start = Math.max(0, end - 30)
  return {
    items: conversation.messages.slice(start, end).map((m) => messageAnswer(m, conversation, user.id)),
    hasMore: start > 0,
  }
}

// POST /conversations/:id/messages  { body }
// Saved, then sent to both people's sockets as 'message:new' (also to the sender's other tabs).
export async function send({ id }, query, data) {
  const { user } = await apiCall('get', '/auth/me')
  const conversation = findConversation(id)
  const body = String(data.body || '').trim()
  if (!body) fail(400, 'Please correct the highlighted fields', { body: 'Write a message first.' })
  if (body.length > 2000) fail(400, 'Please correct the highlighted fields', { body: 'Use at most 2,000 characters.' })

  const mine = message('me', body, new Date().toISOString())
  conversation.messages.push(mine)
  serverEmit('message:new', { conversationId: id, message: messageAnswer(mine, conversation, user.id) })

  setTimeout(() => {
    const reply = message('them', REPLIES[nextReply % REPLIES.length], new Date().toISOString())
    nextReply += 1
    conversation.messages.push(reply)
    conversation.unread += 1
    serverEmit('message:new', { conversationId: id, message: messageAnswer(reply, conversation, user.id) })
  }, REPLY_DELAY)

  return { message: messageAnswer(mine, conversation, user.id) }
}

// POST /conversations/:id/read   marks the other person's messages as read
export async function read({ id }) {
  const { user } = await apiCall('get', '/auth/me')
  const conversation = findConversation(id)
  conversation.unread = 0
  return { conversation: answer(conversation, user.id) }
}

// ---------- helpers ----------

function findConversation(id) {
  const conversation = db.conversations.find((c) => c.id === id)
  if (!conversation) fail(404, 'Conversation not found')
  return conversation
}

// A stored conversation -> the `conversation` object of the answers (PLAN.md, Phase 3.C).
function answer(c, userId) {
  const last = c.messages[c.messages.length - 1]
  return {
    id: c.id,
    myRole: c.role,
    space: c.space,
    otherPerson: c.other,
    lastMessage: last ? { body: last.body, createdAt: last.createdAt, senderId: senderId(last, c, userId) } : null,
    unreadCount: c.unread,
    updatedAt: last ? last.createdAt : c.createdAt,
  }
}

function messageAnswer(m, c, userId) {
  return { id: m.id, conversationId: c.id, body: m.body, senderId: senderId(m, c, userId), createdAt: m.createdAt }
}

function senderId(m, c, userId) {
  return m.from === 'me' ? userId : c.other.id
}
