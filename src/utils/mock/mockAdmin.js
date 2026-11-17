import apiCall from '../apiCall'
import { allDisputes, db as disputesDb } from './mockDisputes'
import { fail } from './mockRoutes'

// TEMPORARY fake endpoints for Phase 4.C (PLAN.md): the admin dashboard (stats, users, listings,
// reports) and each user's strike standing. Fake users and spaces fill the lists; every real user
// who logs in in this browser tab is added to the users list too, so the admin can suspend or ban
// them and (logging in as them again WITHOUT refreshing) see the banner. Kept in memory.

const DAY = 24 * 3600000
const ago = (days) => new Date(Date.now() - days * DAY).toISOString()
const later = (days) => new Date(Date.now() + days * DAY).toISOString()

// Users: { id, fullName, email, phone, role, banned, strikes, blockedUntil, lateCancellations, createdAt }
export const db = { users: null, spaces: null, reports: null }

function fakeUser(id, fullName, extra) {
  return {
    id, fullName, email: `${fullName.split(' ')[0].toLowerCase()}@example.com`, phone: '+9647501234567', role: 'user',
    banned: false, strikes: 0, blockedUntil: null, lateCancellations: 0, createdAt: ago(60), ...extra,
  }
}
function users() {
  if (!db.users) {
    db.users = [
      fakeUser('mock-user-1', 'Shilan Ahmed', { role: 'owner', createdAt: ago(70) }),
      fakeUser('mock-user-2', 'Karwan Omer', { role: 'owner', strikes: 1, lateCancellations: 1 }),
      fakeUser('mock-user-3', 'Sara Mahmoud', { strikes: 2, lateCancellations: 2 }),
      fakeUser('mock-user-4', 'Aram Ali', { strikes: 4, blockedUntil: later(5), lateCancellations: 3 }),
      fakeUser('mock-user-6', 'Rebaz Kareem', { role: 'owner', strikes: 1 }), // owns the rooftop and a draft
      fakeUser('mock-user-9', 'Zhilwan Kamal', { role: 'owner', banned: true, createdAt: ago(40) }), // owned the removed room
    ]
  }
  return db.users
}

function spaces() {
  if (!db.spaces) {
    const owner = (id) => { const u = users().find((x) => x.id === id); return { id: u.id, fullName: u.fullName } }
    const s = (n, title, status, ownerId, extra) => ({
      id: `mock-space-${n}`, title, status, city: 'Sulaimani', owner: owner(ownerId), publishedAt: status === 'draft' ? null : ago(30 - n),
      upcomingBookings: 0, removedReason: null, ...extra,
    })
    db.spaces = [
      s(1, 'Quiet study room near Salim Street', 'published', 'mock-user-1', { upcomingBookings: 2 }),
      s(2, 'Meeting room with projector', 'published', 'mock-user-2', { city: 'Erbil', upcomingBookings: 1 }),
      s(4, 'Podcast studio', 'paused', 'mock-user-1'),
      s(5, 'Photo studio with lights', 'published', 'mock-user-2'),
      s(7, 'Rooftop for events (looks fake)', 'published', 'mock-user-6', { upcomingBookings: 1 }),
      s(8, 'Old storage room', 'removed', 'mock-user-9', { removedReason: 'The photos were taken from another website.' }),
      s(9, 'New gaming room', 'draft', 'mock-user-6'),
    ]
  }
  return db.spaces
}

function reports() {
  if (!db.reports) {
    db.reports = [
      { id: 'mock-report-a', targetType: 'space', targetId: 'mock-space-7', target: { label: 'Rooftop for events (looks fake)', link: '/spaces/mock-space-7', excerpt: null },
        reason: 'misleading', details: 'The same photos are on a hotel website.', reporter: { id: 'mock-user-3', fullName: 'Sara Mahmoud' }, status: 'open', adminNote: null, createdAt: ago(1), closedAt: null },
      { id: 'mock-report-b', targetType: 'message', targetId: 'mock-message-77', target: { label: 'A message from Rebaz Kareem', link: '/users/mock-user-6', excerpt: 'Pay me in advance outside the app or I cancel.' },
        reason: 'scam', details: null, reporter: { id: 'mock-user-1', fullName: 'Shilan Ahmed' }, reportedUserId: 'mock-user-6', status: 'open', adminNote: null, createdAt: ago(2), closedAt: null },
      { id: 'mock-report-c', targetType: 'user', targetId: 'mock-user-4', target: { label: 'Aram Ali', link: '/users/mock-user-4', excerpt: null },
        reason: 'harassment', details: 'Rude messages after I declined his request.', reporter: { id: 'mock-user-2', fullName: 'Karwan Omer' }, status: 'closed', adminNote: 'Talked to him; a strike from the no-show dispute.', createdAt: ago(9), closedAt: ago(8) },
    ]
  }
  // Reports sent with the Report button in this tab (mockDisputes.js) join the list.
  for (const r of disputesDb.reports) {
    if (!db.reports.some((x) => x.id === r.id)) {
      db.reports.unshift({
        id: r.id, targetType: r.targetType, targetId: r.targetId,
        target: { label: `${r.targetType} ${r.targetId}`, link: r.targetType === 'message' ? null : `/${r.targetType === 'user' ? 'users' : 'spaces'}/${r.targetId}`, excerpt: null },
        reason: r.reason, details: r.details, reporter: { id: r.reporterId, fullName: 'You (this browser)' }, status: 'open', adminNote: null, createdAt: r.createdAt, closedAt: null,
      })
    }
  }
  return db.reports
}

// The strike rules (PLAN.md 4.C): a block ends by itself, and the count then goes back to 2.
function refresh(u) {
  if (u.blockedUntil && Date.parse(u.blockedUntil) <= Date.now()) {
    u.blockedUntil = null
    if (u.strikes >= 4) u.strikes = 2
  }
  return u
}

// ---------- every user ----------

// GET /users/me/standing   -> { strikes, blocked, bookingBlockedUntil }
export async function standing() {
  const { user } = await apiCall('get', '/auth/me')
  let u = users().find((x) => x.id === user.id)
  if (!u) {
    u = fakeUser(user.id, user.fullName, { email: user.email, phone: user.phone, role: user.role, createdAt: user.createdAt, lateCancellations: user.lateCancellations })
    users().push(u) // a real account seen in this tab: the admin can act on it
  }
  refresh(u)
  return { strikes: u.strikes, blocked: Boolean(u.blockedUntil), bookingBlockedUntil: u.blockedUntil }
}

// ---------- the admin ----------

async function admin() {
  const { user } = await apiCall('get', '/auth/me')
  if (user.role !== 'admin') fail(403, 'Admins only.')
  return user
}

function page(list, query, limit = 20) {
  const p = Math.max(1, Number(query.page) || 1)
  const l = Math.min(100, Number(query.limit) || limit)
  return { items: list.slice((p - 1) * l, p * l), total: list.length }
}

// GET /admin/stats
export async function stats() {
  await admin()
  const us = users().map(refresh)
  const count = (list, key) => list.reduce((c, x) => ({ ...c, [x[key]]: (c[x[key]] || 0) + 1 }), {})
  const disputes = allDisputes()
  return {
    users: { total: us.length, owners: us.filter((u) => u.role === 'owner').length, blocked: us.filter((u) => u.blockedUntil).length, banned: us.filter((u) => u.banned).length },
    spaces: { draft: 0, published: 0, paused: 0, removed: 0, ...count(spaces(), 'status') },
    // fake numbers
    bookingsThisMonth: { pending: 4, accepted: 11, in_progress: 1, completed: 23, cancelled: 3, declined: 2, expired: 1, missed: 1, timed_out: 0 },
    bookingsLastMonth: { pending: 0, accepted: 0, in_progress: 0, completed: 31, cancelled: 6, declined: 3, expired: 2, missed: 2, timed_out: 1 },
    disputes: { awaiting_response: disputes.filter((d) => d.status === 'awaiting_response').length, under_review: disputes.filter((d) => d.status === 'under_review').length },
    openReports: reports().filter((r) => r.status === 'open').length,
  }
}

// GET /admin/users?q=&status=all|blocked|banned&page=&limit=
export async function listUsers(params, query) {
  await admin()
  const q = String(query.q || '').trim().toLowerCase()
  const found = users()
    .map(refresh)
    .filter((u) => !q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.phone.includes(q))
    .filter((u) => (query.status === 'blocked' ? u.blockedUntil && !u.banned : query.status === 'banned' ? u.banned : true))
  return page(found.map(userAnswer), query)
}

// POST /admin/users/:id/status   { action: 'suspend'|'lift'|'ban', days (suspend), reason }
export async function changeUser({ id }, query, body) {
  const me = await admin()
  const u = users().find((x) => x.id === id)
  if (!u) fail(404, 'User not found')
  if (u.id === me.id || u.role === 'admin') fail(400, "Admins can't be suspended or banned here.")
  if (u.banned) fail(409, 'This account is banned. A ban is final.')
  const reason = String(body.reason || '').trim()
  const fields = {}
  if (!['strikes', 'suspend', 'lift', 'ban'].includes(body.action)) fields.action = 'Choose strikes, suspend, lift or ban.'
  if (body.action === 'suspend' && (!Number.isInteger(body.days) || body.days < 1 || body.days > 365)) fields.days = 'Enter 1 to 365 days.'
  if (body.action === 'strikes') {
    if (!Number.isInteger(body.strikes) || body.strikes < 0 || body.strikes > 4) fields.strikes = 'Choose 0 to 4.'
    else if (body.strikes === refresh(u).strikes) fields.strikes = 'Choose a different number.'
  }
  if (!reason) fields.reason = 'Write the reason; the person sees it.'
  else if (reason.length > 500) fields.reason = 'Use at most 500 characters.'
  if (Object.keys(fields).length > 0) fail(400, 'Please correct the highlighted fields', fields)
  if (body.action === 'lift' && !refresh(u).blockedUntil) fail(409, "This person isn't blocked.")

  // Strikes (agreed 16 Nov): reaching 4 starts the 7-day block (a longer block already running stays);
  // lowering never ends a block. The backend also notifies the person (strikes_changed) and, when it
  // goes up, restarts the 90 days without a strike.
  if (body.action === 'strikes') {
    if (body.strikes === 4) {
      const week = Date.now() + 7 * DAY
      if (!u.blockedUntil || Date.parse(u.blockedUntil) < week) u.blockedUntil = new Date(week).toISOString()
    }
    u.strikes = body.strikes
  }
  if (body.action === 'suspend') u.blockedUntil = new Date(Date.now() + body.days * DAY).toISOString()
  if (body.action === 'lift') {
    u.blockedUntil = new Date(Date.now() - 1000).toISOString()
    refresh(u)
  }
  if (body.action === 'ban') {
    u.banned = true
    u.blockedUntil = null
    // The backend also cancels every upcoming booking of theirs, and hides their spaces.
    spaces().filter((s) => s.owner.id === u.id).forEach((s) => (s.upcomingBookings = 0))
  }
  return { user: userAnswer(u) }
}

// GET /admin/spaces?q=&status=&page=&limit=
export async function listSpaces(params, query) {
  await admin()
  const q = String(query.q || '').trim().toLowerCase()
  const found = spaces()
    .filter((s) => !q || s.title.toLowerCase().includes(q) || s.owner.fullName.toLowerCase().includes(q))
    .filter((s) => !query.status || s.status === query.status)
  return page(found, query)
}

// POST /admin/spaces/:id/status   { status: 'published'|'paused'|'removed', reason }
export async function changeSpace({ id }, query, body) {
  await admin()
  const s = spaces().find((x) => x.id === id)
  if (!s) fail(404, 'Space not found')
  const reason = String(body.reason || '').trim()
  const fields = {}
  if (!['published', 'paused', 'removed'].includes(body.status)) fields.status = 'Choose publish, pause or remove.'
  if (body.status !== 'published' && !reason) fields.reason = 'Write the reason; the owner sees it.'
  if (reason.length > 500) fields.reason = 'Use at most 500 characters.'
  if (Object.keys(fields).length > 0) fail(400, 'Please correct the highlighted fields', fields)
  if (s.status === 'draft') fail(409, "A draft isn't public; there is nothing to change.")
  if (s.status === body.status) fail(409, `It is already ${body.status}.`)
  s.status = body.status
  s.removedReason = body.status === 'removed' ? reason : null
  if (body.status === 'removed') s.upcomingBookings = 0 // the backend cancels them all and tells the renters
  if (body.status === 'published') s.publishedAt = s.publishedAt || new Date().toISOString()
  return { space: s }
}

// GET /admin/reports?status=open|closed&sort=newest|oldest&page=&limit=   newest first by default
export async function listReports(params, query) {
  await admin()
  const dir = query.sort === 'oldest' ? 1 : -1
  const found = reports().filter((r) => !query.status || r.status === query.status).sort((a, b) => dir * a.createdAt.localeCompare(b.createdAt))
  const answer = page(found, query)
  return { ...answer, items: answer.items.map(reportAnswer) }
}

// A user of the mock, or a stand-in for an account it doesn't know (reports sent from this tab
// point at real ids), so the admin can still act on someone.
function person(id, fallbackName) {
  let u = users().find((x) => x.id === id)
  if (!u) {
    u = fakeUser(id, fallbackName)
    users().push(u)
  }
  return refresh(u)
}

// A report as the admin sees it (16 Nov): the reporter's role, the reported person (the profile,
// the message's sender or the space's owner) and the space, in the same shapes as /admin/users
// and /admin/spaces, so the page can act on them.
function reportAnswer(r) {
  let space = null
  if (r.targetType === 'space') {
    space = spaces().find((s) => s.id === r.targetId)
    if (!space) {
      const owner = users()[0]
      space = { id: r.targetId, title: 'A reported space', status: 'published', city: 'Sulaimani', owner: { id: owner.id, fullName: owner.fullName }, publishedAt: ago(10), upcomingBookings: 0, removedReason: null }
      spaces().push(space)
    }
  }
  const reportedId = space ? space.owner.id : r.reportedUserId || (r.targetType === 'user' ? r.targetId : `sender-of-${r.targetId}`)
  const reporter = users().find((u) => u.id === r.reporter.id)
  return {
    ...r,
    reporter: { ...r.reporter, role: reporter ? reporter.role : 'user' },
    reportedUser: userAnswer(person(reportedId, r.targetType === 'message' ? 'The message sender' : 'The reported person')),
    reportedSpace: space,
  }
}

// POST /admin/reports/:id/close   { adminNote }
export async function closeReport({ id }, query, body) {
  await admin()
  const r = reports().find((x) => x.id === id)
  if (!r) fail(404, 'Report not found')
  if (r.status === 'closed') fail(409, 'This report is already closed.')
  const note = String(body.adminNote || '').trim()
  if (!note) fail(400, 'Please correct the highlighted fields', { adminNote: 'Write what you did (or why nothing).' })
  if (note.length > 1000) fail(400, 'Please correct the highlighted fields', { adminNote: 'Use at most 1000 characters.' })
  Object.assign(r, { status: 'closed', adminNote: note, closedAt: new Date().toISOString() })
  return { report: reportAnswer(r) }
}

// The user as the admin's answers carry it.
function userAnswer(u) {
  return {
    id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, role: u.role,
    accountStatus: u.banned ? 'banned' : 'active', strikes: u.strikes,
    blocked: Boolean(u.blockedUntil), bookingBlockedUntil: u.blockedUntil,
    lateCancellations: u.lateCancellations, createdAt: u.createdAt,
  }
}
