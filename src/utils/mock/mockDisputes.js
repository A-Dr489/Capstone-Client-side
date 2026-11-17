import apiCall from '../apiCall'
import { MAX_EVIDENCE_PHOTOS, OWNER_KINDS, RENTER_KINDS, REPORT_REASONS } from '../disputes'
import { imageFileError } from '../validation'
import { fail } from './mockRoutes'

// TEMPORARY fake endpoints for Phase 4.B (PLAN.md): disputes, the admin's dispute screens, and the
// Report button. The bookings and chats are real: the mock reads them from the backend when a
// dispute is opened, and keeps the disputes here, in memory (a refresh forgets them). Photos stay
// in this browser (local blob: addresses). Four fake disputes fill the admin's list.
// To try the admin side on your own dispute: log out and log in as an admin WITHOUT refreshing.

const HOUR = 3600000
const iso = (ms) => new Date(ms).toISOString()
const ago = (hours) => iso(Date.now() - hours * HOUR)

export const db = { disputes: null, reports: [] }
let counter = 0

// ---------- the people's side ----------

// GET /bookings/:id/dispute   -> { dispute | null, canOpen, openUntil }
export async function forBooking({ id }) {
  const [{ booking }, user] = await Promise.all([apiCall('get', `/bookings/${id}`), me()])
  const dispute = all().find((d) => d.bookingId === id)
  const openUntil = closedAt(booking) === null ? null : iso(closedAt(booking) + 48 * HOUR)
  return {
    dispute: dispute ? answer(dispute, user) : null,
    canOpen: !dispute && openUntil !== null && Date.now() < Date.parse(openUntil),
    openUntil,
  }
}

// POST /bookings/:id/dispute   multipart: kind, description, photos (0–5)
export async function open({ id }, query, form) {
  const [{ booking }, user] = await Promise.all([apiCall('get', `/bookings/${id}`), me()])
  if (all().some((d) => d.bookingId === id)) fail(409, 'A problem was already reported for this booking.')
  if (!['renter', 'owner'].includes(booking.myRole)) fail(403, 'This is not your booking.')
  const closed = closedAt(booking)
  if (closed === null || Date.now() > closed + 48 * HOUR) {
    fail(409, 'Problems can be reported up to 48 hours after a booking ends.')
  }
  const kind = form.get('kind')
  const text = String(form.get('description') || '').trim()
  const fields = {}
  const kinds = booking.myRole === 'owner' ? OWNER_KINDS : RENTER_KINDS // each side has its own list
  if (!kinds.some((k) => k.value === kind)) fields.kind = 'Choose what the problem is about.'
  if (!text) fields.description = 'Describe what happened.'
  else if (text.length > 2000) fields.description = 'Use at most 2,000 characters.'
  const photos = checkPhotos(form, fields)
  if (Object.keys(fields).length > 0) fail(400, 'Please correct the highlighted fields', fields)

  const now = Date.now()
  const side = booking.myRole
  const other = side === 'renter' ? booking.owner : booking.renter
  counter += 1
  const dispute = {
    id: `mock-dispute-${Date.now()}-${counter}`,
    bookingId: id,
    status: 'awaiting_response',
    kind,
    openedBy: side,
    statement: { text, photos, at: iso(now) },
    reply: null,
    replyDueAt: iso(now + 48 * HOUR),
    resolution: null,
    // For the admin: the booking and the two people's chat as they were when it was opened.
    booking: { ...booking, myRole: undefined },
    renter: person(booking.renter),
    owner: person(booking.owner),
    messages: await chatWith(booking.space.id, other.id),
  }
  all().push(dispute)
  return { dispute: answer(dispute, user) }
}

// GET /disputes/:id   (its two people, and admins)
export async function details({ id }) {
  const user = await me()
  return { dispute: answer(find(id, user), user) }
}

// POST /disputes/:id/reply   multipart: text, photos (0–5). The other side, once, within 48 h.
export async function reply({ id }, query, form) {
  const user = await me()
  const dispute = find(id, user)
  const side = sideOf(dispute, user)
  if (side === dispute.openedBy || side === 'admin') fail(403, 'Only the other person can reply.')
  if (dispute.status !== 'awaiting_response') fail(409, 'The time to reply is over.')
  const text = String(form.get('text') || '').trim()
  const fields = {}
  if (!text) fields.text = 'Write your side of the story.'
  else if (text.length > 2000) fields.text = 'Use at most 2,000 characters.'
  const photos = checkPhotos(form, fields)
  if (Object.keys(fields).length > 0) fail(400, 'Please correct the highlighted fields', fields)
  dispute.reply = { text, photos, at: new Date().toISOString() }
  dispute.status = 'under_review'
  return { dispute: answer(dispute, user) }
}

// ---------- the admin's side ----------

// GET /admin/disputes?status=&sort=newest|oldest&page=&limit=
// Without sort: open ones oldest first, resolved newest first.
export async function adminList(params, query) {
  const user = await admin()
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Number(query.limit) || 20)
  const sort = query.sort || (query.status === 'resolved' ? 'newest' : 'oldest')
  const found = all()
    .filter((d) => !query.status || d.status === query.status)
    .sort((a, b) => (sort === 'newest' ? -1 : 1) * a.statement.at.localeCompare(b.statement.at))
  return { items: found.slice((page - 1) * limit, page * limit).map((d) => answer(d, user)), total: found.length }
}

// GET /admin/disputes/:id   -> { dispute, booking, messages }
export async function adminDetails({ id }) {
  const user = await admin()
  const dispute = find(id, user)
  return { dispute: answer(dispute, user), booking: dispute.booking, messages: dispute.messages }
}

// POST /admin/disputes/:id/resolve   { decision, action: null|'strike'|'suspend'|'ban', target, suspendDays }
// No money in the decision (your rule): the admin can only strike, suspend (a booking block for
// 1–365 days, whatever the strike count) or ban (no login any more). The mock only records it.
export async function resolve({ id }, query, body) {
  const user = await admin()
  const dispute = find(id, user)
  if (dispute.status === 'resolved') fail(409, 'This dispute is already resolved.')
  const decision = String(body.decision || '').trim()
  const fields = {}
  if (!decision) fields.decision = 'Write the decision both people will read.'
  else if (decision.length > 2000) fields.decision = 'Use at most 2,000 characters.'
  if (body.action && !['strike', 'suspend', 'ban'].includes(body.action)) fields.action = 'Use strike, suspend or ban.'
  if (body.action && !['renter', 'owner'].includes(body.target)) fields.target = 'Choose who it applies to.'
  if (body.action === 'suspend' && (!Number.isInteger(body.suspendDays) || body.suspendDays < 1 || body.suspendDays > 365)) {
    fields.suspendDays = 'Enter 1 to 365 days.'
  }
  if (Object.keys(fields).length > 0) fail(400, 'Please correct the highlighted fields', fields)
  dispute.status = 'resolved'
  dispute.resolution = {
    decision,
    action: body.action || null,
    target: body.action ? body.target : null,
    suspendDays: body.action === 'suspend' ? body.suspendDays : null,
    at: new Date().toISOString(),
  }
  return { dispute: answer(dispute, user) }
}

// ---------- the Report button ----------

// POST /reports   { targetType: 'user'|'space'|'message', targetId, reason, details }
export async function report(params, query, body) {
  const user = await me()
  const fields = {}
  if (!['user', 'space', 'message'].includes(body.targetType) || !body.targetId) fields.targetId = 'Unknown thing to report.'
  if (!REPORT_REASONS.some((r) => r.value === body.reason)) fields.reason = 'Choose a reason.'
  const details = String(body.details || '').trim()
  if (details.length > 500) fields.details = 'Use at most 500 characters.'
  if (Object.keys(fields).length > 0) fail(400, 'Please correct the highlighted fields', fields)
  if (body.targetType === 'user' && body.targetId === user.id) fail(400, "You can't report yourself.")
  if (db.reports.some((r) => r.reporterId === user.id && r.targetType === body.targetType && r.targetId === body.targetId)) {
    fail(409, 'You already reported this. Our team will look at it.')
  }
  counter += 1
  const saved = { id: `mock-report-${counter}`, reporterId: user.id, targetType: body.targetType, targetId: body.targetId, reason: body.reason, details: details || null, status: 'open', createdAt: new Date().toISOString() }
  db.reports.push(saved)
  return { report: saved }
}

// ---------- helpers ----------

async function me() {
  const { user } = await apiCall('get', '/auth/me')
  return user
}

async function admin() {
  const user = await me()
  if (user.role !== 'admin') fail(403, 'Admins only.')
  return user
}

// When the booking closed (ms), or null while it is still open. The backend knows the exact moment;
// the mock works it out: both check-outs (completed), 2 h after the end (completed by the job, or
// timed out), or the end (missed).
function closedAt(b) {
  const out = b.confirmations.check_out
  if (b.status === 'completed' && out.renter && out.owner) return Math.max(Date.parse(out.renter), Date.parse(out.owner))
  if (b.status === 'completed' || b.status === 'timed_out') return Date.parse(b.endAt) + 2 * HOUR
  if (b.status === 'missed') return Date.parse(b.endAt)
  return null
}

// The person's side: renter, owner, or admin; anyone else gets 403.
function sideOf(dispute, user) {
  if (user.role === 'admin') return 'admin'
  if (user.id === dispute.renter.id) return 'renter'
  if (user.id === dispute.owner.id) return 'owner'
  return null
}

function find(id, user) {
  const dispute = all().find((d) => d.id === id)
  if (!dispute) fail(404, 'Dispute not found')
  if (!sideOf(dispute, user)) fail(403, 'This is not your dispute.')
  return dispute
}

// The job: 48 h without a reply → under review. (Also used by the admin's stats, mockAdmin.js.)
export function allDisputes() {
  return all()
}
function all() {
  if (!db.disputes) db.disputes = startingDisputes()
  for (const d of db.disputes) {
    if (d.status === 'awaiting_response' && Date.parse(d.replyDueAt) <= Date.now()) d.status = 'under_review'
  }
  return db.disputes
}

// The dispute object of the answers (PLAN.md, Phase 4.B).
function answer(d, user) {
  return {
    id: d.id, bookingId: d.bookingId, status: d.status, kind: d.kind, openedBy: d.openedBy, myRole: sideOf(d, user),
    openedAt: d.statement.at, statement: d.statement, reply: d.reply, replyDueAt: d.replyDueAt, resolution: d.resolution,
    booking: { id: d.booking.id, status: d.booking.status, startAt: d.booking.startAt, endAt: d.booking.endAt, space: { id: d.booking.space.id, title: d.booking.space.title } },
    renter: d.renter, owner: d.owner,
  }
}

function person(p) {
  return { id: p.id, fullName: p.fullName, profilePhotoUrl: p.profilePhotoUrl } // never a phone
}

function checkPhotos(form, fields) {
  const files = form.getAll('photos')
  if (files.length > MAX_EVIDENCE_PHOTOS) fields.photos = `Up to ${MAX_EVIDENCE_PHOTOS} photos.`
  const bad = files.map(imageFileError).find(Boolean)
  if (bad) fields.photos = bad
  return files.map((file, i) => ({ id: `mock-photo-${Date.now()}-${i}`, url: URL.createObjectURL ? URL.createObjectURL(file) : '' }))
}

// The two people's chat about the space, read with the reporter's login (best effort).
async function chatWith(spaceId, otherId) {
  try {
    const { items } = await apiCall('get', '/conversations', null, { page: 1, limit: 50 })
    const c = items.find((x) => x.space.id === spaceId && x.otherPerson.id === otherId)
    if (!c) return []
    const { items: messages } = await apiCall('get', `/conversations/${c.id}/messages`)
    return messages.map((m) => ({ id: m.id, senderId: m.senderId, body: m.body, createdAt: m.createdAt }))
  } catch {
    return []
  }
}

// Four fake disputes between fake people, so the admin's list isn't empty (two to decide).
function startingDisputes() {
  const sara = { id: 'mock-user-3', fullName: 'Sara Mahmoud', profilePhotoUrl: null }
  const karwan = { id: 'mock-user-2', fullName: 'Karwan Omer', profilePhotoUrl: null }
  const aram = { id: 'mock-user-4', fullName: 'Aram Ali', profilePhotoUrl: null }
  const shilan = { id: 'mock-user-1', fullName: 'Shilan Ahmed', profilePhotoUrl: null }
  const steps = (times) => Object.fromEntries(['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out'].map((s) => [s, times[s] || { renter: null, owner: null }]))
  const fakeBooking = (n, space, hoursAgo, extra) => ({
    id: `mock-booking-${n}`, status: 'completed', startAt: ago(hoursAgo + 2), endAt: ago(hoursAgo), hours: 2,
    totalPriceIqd: 30000, depositIqd: 20000, paymentTiming: 'end', depositKept: null,
    space: { id: `mock-space-${n}`, title: space }, confirmations: steps({}), ...extra,
  })
  const at = (h) => ({ renter: ago(h), owner: ago(h) })
  return [
    {
      id: 'mock-dispute-1', bookingId: 'mock-booking-21', status: 'under_review', kind: 'deposit', openedBy: 'renter',
      statement: { text: 'The owner kept my whole deposit because of a scratch on the table that was already there when I arrived.', photos: [], at: ago(30) },
      reply: { text: 'The scratch is new. I checked the room the morning before the booking.', photos: [], at: ago(20) },
      replyDueAt: ago(-18), resolution: null,
      booking: fakeBooking(21, 'Meeting room with projector', 40, {
        depositKept: { reason: 'A deep scratch on the big table.', at: ago(40.5) },
        confirmations: steps({ check_in: at(42), deposit_paid: at(41.9), payment: at(40.8), check_out: at(40.2) }),
      }),
      renter: sara, owner: karwan,
      messages: [
        { id: 'm1', senderId: sara.id, body: 'Hi, is the table big enough for 6 people?', createdAt: ago(60) },
        { id: 'm2', senderId: karwan.id, body: 'Yes, it seats 8.', createdAt: ago(59) },
        { id: 'm3', senderId: sara.id, body: 'There was already a scratch on the table when we came in.', createdAt: ago(40) },
      ],
    },
    {
      id: 'mock-dispute-4', bookingId: 'mock-booking-24', status: 'under_review', kind: 'house_rules', openedBy: 'owner',
      statement: { text: 'They brought 12 people for a room for 6, and someone smoked inside although the rules say no smoking.', photos: [], at: ago(60) },
      reply: null, replyDueAt: ago(12), resolution: null, // no reply in 48 h, so it went to review by itself
      booking: fakeBooking(24, 'Your podcast studio (fake)', 66, {
        depositIqd: 0,
        confirmations: steps({ check_in: at(68), payment: at(66.5), check_out: at(66.1) }),
      }),
      renter: { id: 'mock-user-6', fullName: 'Rebaz Kareem', profilePhotoUrl: null }, owner: shilan,
      messages: [
        { id: 'm4', senderId: 'mock-user-6', body: 'Can a few friends come to watch the recording?', createdAt: ago(80) },
        { id: 'm5', senderId: shilan.id, body: 'At most 6 people in total, please, and no smoking.', createdAt: ago(79) },
        { id: 'm6', senderId: 'mock-user-6', body: 'Sure, no problem.', createdAt: ago(78.5) },
      ],
    },
    {
      id: 'mock-dispute-2', bookingId: 'mock-booking-22', status: 'awaiting_response', kind: 'no_show', openedBy: 'owner',
      statement: { text: 'Aram never came. I waited at the space for the whole booking.', photos: [], at: ago(5) },
      reply: null, replyDueAt: ago(-43), resolution: null,
      booking: fakeBooking(22, 'Quiet study room near Salim Street', 8, { status: 'missed', depositIqd: 0, confirmations: steps({ check_in: { renter: null, owner: ago(9.8) } }) }),
      renter: aram, owner: shilan, messages: [],
    },
    {
      id: 'mock-dispute-3', bookingId: 'mock-booking-23', status: 'resolved', kind: 'damage', openedBy: 'owner',
      statement: { text: 'A chair was broken after the booking.', photos: [], at: ago(200) },
      reply: { text: 'It was already loose, we only sat on it.', photos: [], at: ago(190) },
      replyDueAt: ago(152),
      resolution: { decision: 'The chair was already loose, but it was used roughly. A strike for the renter.', action: 'strike', target: 'renter', suspendDays: null, at: ago(150) },
      booking: fakeBooking(23, 'Your workshop room (fake)', 210, { confirmations: steps({ check_in: at(212), deposit_paid: at(211.9), payment: at(211.8), deposit_returned: at(210.2), check_out: at(210.1) }) }),
      renter: sara, owner: shilan, messages: [],
    },
  ]
}
