import apiCall from '../apiCall'
import { addDays, sulaimaniDate, toUtcIso } from '../format'
import { serverEmit } from './fakeSocket'
import { fail } from './mockRoutes'

// TEMPORARY fake bookings for Phases 3.A and 3.B (PLAN.md), until the backend builds /bookings.
// Kept in memory: a refresh brings back the starting data.
//
// The fake bookings are not linked to your real account or spaces (your choice):
//   - "Bookings I made": bookings on two fake spaces, by you.
//   - "My spaces' bookings": fake renters booking two fake spaces of yours.
// Booking a REAL space from its details page also works: the mock reads that space and its calendar
// from the real backend, checks the hours, and keeps the new booking here.
// Check-in, payment and check-out (Phase 3.B): when you confirm a step, the fake other person confirms
// the same step OTHER_SIDE_DELAY later (your choice), so a booking can be followed to the end.

const HOUR = 3600000
const TODAY = sulaimaniDate()
const at = (day, time) => toUtcIso(addDays(TODAY, day), time) // `day` days from today, Sulaimani time
const hoursFromNow = (hours) => new Date(Date.now() + hours * HOUR).toISOString()
// About 5 hours from now, on a half hour: an accepted booking that is less than 24 h away.
const SOON = new Date(Math.ceil((Date.now() + 5 * HOUR) / (HOUR / 2)) * (HOUR / 2)).toISOString()
// The current half hour (e.g. 18:00 at 18:20): bookings that are happening right now start around it.
const NOW_SLOT = Math.floor(Date.now() / (HOUR / 2)) * (HOUR / 2)
const nowSlot = (minutes) => new Date(NOW_SLOT + minutes * 60000).toISOString()
export const OTHER_SIDE_DELAY = 5000

// The five steps both people confirm (Phase 3.B), in order.
export const STEPS = ['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out']

// Who "you" are in the fake bookings. Pages never show your own name on a booking.
const YOU = { id: 'mock-you', fullName: 'You', profilePhotoUrl: null, phone: null }

export const OWNERS = {
  shilan: { id: 'mock-user-1', fullName: 'Shilan Ahmed', profilePhotoUrl: null },
  karwan: { id: 'mock-user-2', fullName: 'Karwan Omer', profilePhotoUrl: null },
}
export const RENTERS = {
  sara: { id: 'mock-user-3', fullName: 'Sara Mahmoud', profilePhotoUrl: null, phone: '+9647501112233' },
  aram: { id: 'mock-user-4', fullName: 'Aram Ali', profilePhotoUrl: null, phone: '+9647704445566' },
  lana: { id: 'mock-user-5', fullName: 'Lana Hussein', profilePhotoUrl: null, phone: '+9647517778899' },
  rebaz: { id: 'mock-user-6', fullName: 'Rebaz Kareem', profilePhotoUrl: null, phone: '+9647721234500' },
}

// The space fields a booking carries (the written address is on every booking: location is public).
export const SPACES = {
  study: {
    id: 'mock-space-1', title: 'Quiet study room near Salim Street', city: 'Sulaimani', coverPhotoUrl: null,
    landmark: 'Opposite the Grand Millennium hotel', addressText: 'Salim Street, building 12, 2nd floor',
    lat: 35.5617, lng: 45.4364, hourlyPriceIqd: 8000, securityDepositIqd: 10000, paymentTiming: 'start', bufferMinutes: 0,
  },
  meeting: {
    id: 'mock-space-2', title: 'Meeting room with projector', city: 'Erbil', coverPhotoUrl: null,
    landmark: 'Next to Family Mall, gate 3', addressText: '100m Street, Ankawa', lat: 36.2237, lng: 44.0112,
    hourlyPriceIqd: 15000, securityDepositIqd: 0, paymentTiming: 'end', bufferMinutes: 30,
  },
  workshop: {
    id: 'mock-space-3', title: 'Your workshop room (fake)', city: 'Sulaimani', coverPhotoUrl: null,
    landmark: 'Behind Azadi Park', addressText: 'Sarchinar Road, house 40', lat: 35.5702, lng: 45.4083,
    hourlyPriceIqd: 12000, securityDepositIqd: 20000, paymentTiming: 'start', bufferMinutes: 30,
  },
  podcast: {
    id: 'mock-space-4', title: 'Your podcast studio (fake)', city: 'Sulaimani', coverPhotoUrl: null,
    landmark: 'Above Zara café', addressText: 'Mawlawi Street 7', lat: 35.5589, lng: 45.4421,
    hourlyPriceIqd: 20000, securityDepositIqd: 0, paymentTiming: 'end', bufferMinutes: 0,
  },
}

let counter = 0
// A stored fake booking. `role` is your side of it: 'renter' (you booked) or 'owner' (your space).
function fake(role, space, other, startAt, hours, status, extra = {}) {
  counter += 1
  return {
    id: `mock-booking-${counter}`,
    role,
    status,
    startAt,
    endAt: new Date(Date.parse(startAt) + hours * HOUR).toISOString(),
    hours,
    attendees: 2,
    purpose: '',
    totalPriceIqd: hours * space.hourlyPriceIqd,
    depositIqd: space.securityDepositIqd,
    paymentTiming: space.paymentTiming,
    requiresApproval: true,
    expiresAt: null,
    createdAt: hoursFromNow(-30),
    declineReason: null,
    cancelReason: null,
    cancelledBy: null,
    isLateCancellation: false,
    // { check_in: { renter: '2026-…' | null, owner: … }, … } for the five steps
    confirmations: Object.fromEntries(STEPS.map((step) => [step, { renter: null, owner: null }])),
    depositKept: null, // { reason, at } when the owner kept the deposit instead of returning it
    space,
    renter: role === 'renter' ? YOU : other,
    owner: role === 'renter' ? other : YOU,
    ...extra,
  }
}

// Confirmations for `steps`, by both people, a few minutes after `startAt` (for the fake data).
function confirmedSteps(startAt, steps, onlyRenter = []) {
  const confirmations = Object.fromEntries(STEPS.map((step) => [step, { renter: null, owner: null }]))
  steps.forEach((step, i) => {
    const time = new Date(Date.parse(startAt) + (i + 1) * 3 * 60000).toISOString()
    confirmations[step] = { renter: time, owner: onlyRenter.includes(step) ? null : time }
  })
  return confirmations
}

export const db = {
  bookings: [
    // You are the renter
    fake('renter', SPACES.study, OWNERS.shilan, at(2, '17:00'), 2, 'pending', { expiresAt: hoursFromNow(9), purpose: 'Exam revision with a friend' }),
    fake('renter', SPACES.meeting, OWNERS.karwan, SOON, 1, 'accepted', { attendees: 6, requiresApproval: false }), // starts within 24 h: a late cancel
    fake('renter', SPACES.study, OWNERS.shilan, at(6, '10:00'), 3, 'accepted'),
    // Phase 3.B: started up to 30 minutes ago, nobody has checked in yet
    fake('renter', SPACES.study, OWNERS.shilan, nowSlot(0), 2, 'accepted', { purpose: 'Group study' }),
    // Phase 3.B: in progress, both checked in; the cash (paid at the end) isn't confirmed yet
    fake('renter', SPACES.meeting, OWNERS.karwan, nowSlot(-60), 3, 'in_progress', {
      attendees: 5, confirmations: confirmedSteps(nowSlot(-60), ['check_in']),
    }),
    // Nobody checked out within 2 h of the end
    fake('renter', SPACES.meeting, OWNERS.karwan, at(-1, '10:00'), 2, 'timed_out', {
      attendees: 3, confirmations: confirmedSteps(at(-1, '10:00'), ['check_in', 'payment']),
    }),
    fake('renter', SPACES.meeting, OWNERS.karwan, at(-3, '18:00'), 2, 'completed', {
      attendees: 5, confirmations: confirmedSteps(at(-3, '18:00'), ['check_in', 'payment', 'check_out']),
    }),
    fake('renter', SPACES.study, OWNERS.shilan, at(-6, '09:00'), 2, 'declined', { declineReason: 'The room is being painted that week, sorry!' }),
    fake('renter', SPACES.meeting, OWNERS.karwan, at(-9, '14:00'), 1, 'cancelled', { cancelledBy: 'renter', cancelReason: 'Our meeting moved online.' }),
    fake('renter', SPACES.study, OWNERS.shilan, at(-12, '16:00'), 2, 'expired'),
    // Your spaces
    fake('owner', SPACES.workshop, RENTERS.sara, at(3, '18:00'), 2, 'pending', { expiresAt: hoursFromNow(11), attendees: 4, purpose: 'Pottery class for beginners' }),
    fake('owner', SPACES.workshop, RENTERS.aram, at(3, '19:00'), 2, 'pending', { expiresAt: hoursFromNow(5), attendees: 3, purpose: 'Team workshop' }), // overlaps Sara's
    fake('owner', SPACES.workshop, RENTERS.lana, at(5, '10:00'), 1, 'pending', { expiresAt: hoursFromNow(2) }),
    fake('owner', SPACES.podcast, RENTERS.rebaz, at(4, '20:00'), 2, 'accepted', { requiresApproval: false, purpose: 'Recording episode 12' }),
    // Phase 3.B: in progress; Sara says she paid the deposit and the price, you haven't confirmed yet
    fake('owner', SPACES.workshop, RENTERS.sara, nowSlot(-30), 2, 'in_progress', {
      attendees: 4, confirmations: confirmedSteps(nowSlot(-30), ['check_in', 'deposit_paid', 'payment'], ['deposit_paid', 'payment']),
    }),
    fake('owner', SPACES.workshop, RENTERS.lana, at(-4, '11:00'), 2, 'completed', {
      confirmations: confirmedSteps(at(-4, '11:00'), ['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out']),
    }),
    fake('owner', SPACES.podcast, RENTERS.sara, at(-8, '15:00'), 1, 'declined', { declineReason: 'Already booked for a private event.' }),
  ],
}

// Which statuses each tab shows (PLAN.md, Phase 3.A).
const TABS = {
  requests: ['pending'],
  upcoming: ['accepted'],
  active: ['in_progress'],
  past: ['completed', 'timed_out', 'declined', 'expired', 'cancelled', 'missed'],
}

// ---------- the endpoints ----------

// POST /bookings/quote  { spaceId, startAt, endAt }
export async function quote(params, query, body) {
  const { space, hours } = await checkRequest(body)
  const problem = await unavailableReason(space, body.startAt, hours)
  return {
    hours,
    totalPriceIqd: hours * space.hourlyPriceIqd,
    depositIqd: space.securityDepositIqd || 0,
    requiresApproval: Boolean(space.requiresApproval),
    available: !problem,
    reason: problem || null,
  }
}

// POST /bookings  { spaceId, startAt, endAt, attendees, purpose }
export async function create(params, query, body) {
  const { user } = await apiCall('get', '/auth/me')
  if (!user.emailVerified) fail(403, 'Confirm your email address before booking.')
  const { space, hours } = await checkRequest(body)
  if (space.owner.id === user.id) fail(403, "You can't book your own space.")

  const attendees = Number(body.attendees)
  if (!Number.isInteger(attendees) || attendees < 1 || attendees > space.capacity) {
    fail(400, 'Please correct the highlighted fields', { attendees: `Enter 1 to ${space.capacity} people.` })
  }
  const purpose = String(body.purpose || '').trim()
  if (purpose.length > 300) fail(400, 'Please correct the highlighted fields', { purpose: 'Use at most 300 characters.' })

  const problem = await unavailableReason(space, body.startAt, hours)
  if (problem) fail(409, 'These hours are no longer free. Choose another time.')

  const requiresApproval = Boolean(space.requiresApproval)
  const booking = {
    ...fake('renter', bookingSpace(space), { id: space.owner.id, fullName: space.owner.fullName, profilePhotoUrl: space.owner.profilePhotoUrl }, body.startAt, hours, requiresApproval ? 'pending' : 'accepted'),
    attendees,
    purpose,
    requiresApproval,
    createdAt: new Date().toISOString(),
    // A request expires after 12 h, or when the booking would start if that is sooner.
    expiresAt: requiresApproval ? new Date(Math.min(Date.now() + 12 * HOUR, Date.parse(body.startAt))).toISOString() : null,
    renter: { ...YOU, id: user.id },
  }
  db.bookings.push(booking)
  if (!requiresApproval) declineOverlapping(booking)
  return { booking: answer(booking) }
}

// GET /bookings?as=renter|owner&tab=requests|upcoming|active|past&page=&limit=
export function list(params, query) {
  runJobs()
  const as = query.as || 'renter'
  const tab = query.tab || 'upcoming'
  if (!['renter', 'owner'].includes(as)) fail(400, 'Please correct the highlighted fields', { as: 'Use renter or owner' })
  if (!TABS[tab]) fail(400, 'Please correct the highlighted fields', { tab: 'Use requests, upcoming, active or past' })
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Number(query.limit) || 20)

  const found = db.bookings
    .filter((b) => b.role === as && TABS[tab].includes(b.status))
    // Past: the most recent first. The others: the soonest first.
    .sort((a, b) => (tab === 'past' ? b.startAt.localeCompare(a.startAt) : a.startAt.localeCompare(b.startAt)))
  return { items: found.slice((page - 1) * limit, page * limit).map(listItem), total: found.length }
}

// GET /bookings/:id
export function details({ id }) {
  runJobs()
  return { booking: answer(findBooking(id)) }
}

// POST /bookings/:id/accept
export function accept({ id }) {
  runJobs()
  const booking = findBooking(id)
  if (booking.role !== 'owner') fail(403, 'Only the owner can answer a request.')
  if (booking.status !== 'pending') fail(409, booking.status === 'expired' ? 'This request has expired.' : 'Only a waiting request can be accepted.')
  if (db.bookings.some((b) => b !== booking && b.status === 'accepted' && overlaps(b, booking))) {
    fail(409, 'These hours were just booked by someone else.')
  }
  booking.status = 'accepted'
  booking.expiresAt = null
  declineOverlapping(booking)
  return { booking: answer(booking) }
}

// POST /bookings/:id/decline  { reason }
export function decline({ id }, query, body) {
  runJobs()
  const booking = findBooking(id)
  if (booking.role !== 'owner') fail(403, 'Only the owner can answer a request.')
  if (booking.status !== 'pending') fail(409, 'Only a waiting request can be declined.')
  booking.declineReason = checkReason(body, 'Tell the renter why.')
  booking.status = 'declined'
  booking.expiresAt = null
  return { booking: answer(booking) }
}

// POST /bookings/:id/cancel  { reason }
// The renter may cancel a waiting request; both sides may cancel an accepted booking before it starts.
// Less than 24 h before the start, cancelling an accepted booking is "late" (it shows on the profile).
export function cancel({ id }, query, body) {
  runJobs()
  const booking = findBooking(id)
  const canCancel =
    (booking.status === 'pending' && booking.role === 'renter') ||
    (booking.status === 'accepted' && Date.parse(booking.startAt) > Date.now())
  if (!canCancel) fail(409, 'This booking can no longer be cancelled.')
  booking.cancelReason = checkReason(body, 'Say why you are cancelling.')
  booking.isLateCancellation = booking.status === 'accepted' && Date.parse(booking.startAt) - Date.now() < 24 * HOUR
  booking.status = 'cancelled'
  booking.cancelledBy = booking.role
  booking.expiresAt = null
  return { booking: answer(booking) }
}

// POST /bookings/:id/confirm  { step }   (Phase 3.B)
// Steps: check_in → deposit_paid → payment → deposit_returned (the deposit ones only with a deposit) → check_out.
// Each needs both people; the fake other person confirms the same step OTHER_SIDE_DELAY later.
export function confirm({ id }, query, body) {
  runJobs()
  const booking = findBooking(id)
  if (!STEPS.includes(body.step)) fail(400, 'Please correct the highlighted fields', { step: `Use one of ${STEPS.join(', ')}` })
  const problem = stepProblem(booking, body.step, Date.now())
  if (problem) fail(409, problem)
  saveConfirmation(booking, body.step, booking.role)

  const otherSide = booking.role === 'renter' ? 'owner' : 'renter'
  setTimeout(() => {
    if (stepProblem(booking, body.step, Date.now())) return
    saveConfirmation(booking, body.step, otherSide)
    // Phase 3.D: the backend tells both people's open pages that the booking changed (silently, no bell).
    serverEmit('booking:updated', { bookingId: booking.id })
  }, OTHER_SIDE_DELAY)
  return { booking: answer(booking) }
}

// POST /bookings/:id/keep-deposit  { reason }   (Phase 3.B, changed after your review)
// Instead of returning the deposit, the owner keeps it and says why (e.g. something was damaged).
// That settles the deposit step, so check-out opens. In Sprint 4 this is where a problem report starts.
export function keepDeposit({ id }, query, body) {
  runJobs()
  const booking = findBooking(id)
  if (booking.role !== 'owner') fail(403, 'Only the owner can keep the deposit.')
  const problem = stepProblem(booking, 'deposit_returned', Date.now())
  if (problem) fail(409, problem)
  if (booking.confirmations.deposit_returned.owner) fail(409, 'You already confirmed returning the deposit.')
  booking.depositKept = { reason: checkReason(body, 'Say why you are keeping the deposit.'), at: new Date().toISOString() }
  return { booking: answer(booking) }
}

// ---------- helpers ----------

function findBooking(id) {
  const booking = db.bookings.find((b) => b.id === id)
  if (!booking) fail(404, 'Booking not found')
  return booking
}

// A stored booking -> the `booking` object of the answers (PLAN.md, Phase 3.A).
function answer(booking) {
  const { role, space, renter, ...rest } = booking
  return {
    ...rest,
    myRole: role,
    space: {
      id: space.id, title: space.title, coverPhotoUrl: space.coverPhotoUrl, city: space.city,
      landmark: space.landmark, addressText: space.addressText, lat: space.lat, lng: space.lng,
    },
    // Only the owner sees the renter's phone. The owner's phone is never sent.
    renter: role === 'owner' ? renter : { id: renter.id, fullName: renter.fullName, profilePhotoUrl: renter.profilePhotoUrl },
  }
}

// The short form used in the lists.
function listItem(booking) {
  const other = booking.role === 'renter' ? booking.owner : booking.renter
  return {
    id: booking.id,
    status: booking.status,
    startAt: booking.startAt,
    endAt: booking.endAt,
    hours: booking.hours,
    attendees: booking.attendees,
    totalPriceIqd: booking.totalPriceIqd,
    requiresApproval: booking.requiresApproval,
    expiresAt: booking.expiresAt,
    space: { id: booking.space.id, title: booking.space.title, coverPhotoUrl: booking.space.coverPhotoUrl, city: booking.space.city },
    otherPerson: { id: other.id, fullName: other.fullName, profilePhotoUrl: other.profilePhotoUrl },
  }
}

// Stands in for the backend's every-minute job (PLAN.md, Phases 3.A and 3.B):
//   - a waiting request past its expiry becomes expired
//   - a confirmed booking whose end has passed without both check-ins becomes missed
//   - 2 h after its end, an in-progress booking becomes completed if one side checked out,
//     or timed_out if nobody did (changed after your review)
function runJobs() {
  const now = Date.now()
  for (const b of db.bookings) {
    if (b.status === 'pending' && Date.parse(b.expiresAt) <= now) b.status = 'expired'
    if (b.status === 'accepted' && Date.parse(b.endAt) <= now) b.status = 'missed'
    const anyCheckOut = b.confirmations.check_out.renter || b.confirmations.check_out.owner
    if (b.status === 'in_progress' && Date.parse(b.endAt) + 2 * HOUR <= now) b.status = anyCheckOut ? 'completed' : 'timed_out'
  }
}

// Why `step` can't be confirmed now (the rules are the same for both people), or '' when it can.
// The booking page shows the same reasons (components/ui/space/ConfirmSteps.jsx).
function stepProblem(b, step, now) {
  const both = (s) => Boolean(b.confirmations[s].renter && b.confirmations[s].owner)
  const hasDeposit = b.depositIqd > 0
  if (step === 'check_in') {
    if (!['accepted', 'in_progress'].includes(b.status)) return "Check-in isn't open for this booking."
    if (now < Date.parse(b.startAt) - 15 * 60000) return 'Check-in opens 15 minutes before the start.'
    if (now >= Date.parse(b.endAt)) return 'The booking time is over.'
    return ''
  }
  if ((step === 'deposit_paid' || step === 'deposit_returned') && !hasDeposit) return 'This booking has no deposit.'
  if (b.status !== 'in_progress') return 'You both need to check in first.'
  if (step === 'deposit_returned') {
    if (b.depositKept) return 'The owner kept the deposit.'
    if (!both('deposit_paid') || !both('payment')) return 'You both need to confirm the deposit and the payment first.'
  }
  if (step === 'check_out') {
    if (!both('payment')) return 'You both need to confirm the payment first.'
    // The deposit is settled when both confirm it was returned, or when the owner kept it.
    if (hasDeposit && !both('deposit_returned') && !b.depositKept) return 'The deposit must be returned (or kept by the owner) first.'
  }
  return ''
}

// Saves one person's confirmation and moves the status on when both have confirmed.
function saveConfirmation(b, step, side) {
  if (b.confirmations[step][side]) return // confirming twice changes nothing
  b.confirmations[step][side] = new Date().toISOString()
  const both = (s) => b.confirmations[s].renter && b.confirmations[s].owner
  if (b.status === 'accepted' && both('check_in')) b.status = 'in_progress'
  if (b.status === 'in_progress' && both('check_out')) b.status = 'completed'
}

// Two bookings of the same space overlap, counting the buffer after each one.
function overlaps(a, b) {
  if (a.space.id !== b.space.id) return false
  const buffer = (a.space.bufferMinutes || 0) * 60000
  return Date.parse(a.startAt) < Date.parse(b.endAt) + buffer && Date.parse(b.startAt) < Date.parse(a.endAt) + buffer
}

// When a booking is accepted (or made instantly), the waiting requests for the same hours are declined.
function declineOverlapping(accepted) {
  for (const b of db.bookings) {
    if (b !== accepted && b.status === 'pending' && overlaps(b, accepted)) {
      b.status = 'declined'
      b.declineReason = 'Another booking for these hours was accepted.'
      b.expiresAt = null
    }
  }
}

function checkReason(body, emptyMessage) {
  const reason = String(body.reason || '').trim()
  if (!reason) fail(400, 'Please correct the highlighted fields', { reason: emptyMessage })
  if (reason.length > 500) fail(400, 'Please correct the highlighted fields', { reason: 'Use at most 500 characters.' })
  return reason
}

// The checks shared by quote and create. Reads the (real) space from the backend.
async function checkRequest(body) {
  const start = Date.parse(body.startAt)
  const end = Date.parse(body.endAt)
  if (!body.spaceId || Number.isNaN(start) || Number.isNaN(end)) {
    fail(400, 'Please correct the highlighted fields', { startAt: 'Choose a date, a start time and the number of hours.' })
  }
  const hours = (end - start) / HOUR
  if (!Number.isInteger(hours) || hours < 1) fail(400, 'Please correct the highlighted fields', { endAt: 'Bookings last whole hours.' })
  if (new Date(start).getUTCMinutes() % 30 !== 0) fail(400, 'Please correct the highlighted fields', { startAt: 'Start on the hour or half hour.' })
  const { space } = await apiCall('get', `/spaces/${body.spaceId}`)
  return { space, hours }
}

// Why these hours can't be booked, or '' when they can. Uses the real calendar of the space,
// plus the bookings made in this mock (the real calendar doesn't know them).
async function unavailableReason(space, startAt, hours) {
  if (hours < space.minHours || hours > space.maxHours) {
    return space.minHours === space.maxHours
      ? `Bookings for this space last exactly ${space.minHours} hours.`
      : `Bookings for this space last ${space.minHours} to ${space.maxHours} hours.`
  }
  const date = sulaimaniDate(startAt)
  const { days } = await apiCall('get', `/spaces/${space.id}/calendar`, null, { from: date, days: 2 })
  const slots = days.flatMap((day) => day.slots)
  const local = new Date(Date.parse(startAt) + 3 * HOUR) // Sulaimani time (UTC+3)
  const first = (local.getUTCHours() * 60 + local.getUTCMinutes()) / 30
  for (let i = first; i < first + hours * 2; i += 1) {
    if (!slots[i] || slots[i].status !== 'free') return "Some of these hours aren't free. Choose another time."
  }
  const asBooking = { space: bookingSpace(space), startAt, endAt: new Date(Date.parse(startAt) + hours * HOUR).toISOString() }
  if (db.bookings.some((b) => b.status === 'accepted' && overlaps(b, asBooking))) {
    return "Some of these hours aren't free. Choose another time."
  }
  return ''
}

// A real space (GET /spaces/:id) -> the fields a booking keeps.
function bookingSpace(space) {
  return {
    id: space.id, title: space.title, city: space.city, coverPhotoUrl: space.photos[0] ? space.photos[0].url : null,
    landmark: space.landmark, addressText: space.addressText, lat: space.lat, lng: space.lng,
    hourlyPriceIqd: space.hourlyPriceIqd, securityDepositIqd: space.securityDepositIqd,
    paymentTiming: space.paymentTiming, bufferMinutes: space.bufferMinutes,
  }
}
