import { db as bookingsDb } from './mockBookings'
import { fail } from './mockRoutes'

// TEMPORARY fake notifications for Phase 3.D (PLAN.md), until the backend builds /notifications.
// A fixed list (your choice): nothing new arrives live on the mock. Kept in memory, so marking them
// read lasts until a refresh. Links point to the fake bookings.

const MINUTE = 60000
const ago = (minutes) => new Date(Date.now() - minutes * MINUTE).toISOString()

// The id of the first fake booking that matches, for the links.
function bookingLink(test) {
  const booking = bookingsDb.bookings.find(test)
  return booking ? `/bookings/${booking.id}` : '/bookings'
}
const mine = (status, renterName) => (b) => b.role === 'owner' && b.status === status && (!renterName || b.renter.fullName.startsWith(renterName))
const made = (status, purpose) => (b) => b.role === 'renter' && b.status === status && (!purpose || b.purpose === purpose)

let counter = 0
function notification(type, title, body, link, minutesAgo, read = true) {
  counter += 1
  return { id: `mock-notification-${counter}`, type, title, body, link, readAt: read ? ago(minutesAgo - 1) : null, createdAt: ago(minutesAgo) }
}

// Newest first. The first three are unread. Built on first use: the mock files import each other,
// so the fake bookings (for the links) may not exist yet when this file loads.
export const db = { notifications: null }
function all() {
  if (!db.notifications) db.notifications = startingNotifications()
  return db.notifications
}

function startingNotifications() {
  return [
    notification('booking_requested', 'New booking request', 'Sara Mahmoud wants to book Your workshop room (fake), 2 hours.', bookingLink(mine('pending', 'Sara')), 20, false),
    notification('booking_requested', 'New booking request', 'Aram Ali wants to book Your workshop room (fake), 2 hours.', bookingLink(mine('pending', 'Aram')), 35, false),
    notification('booking_reminder', 'Starts in 1 hour', 'Group study at Quiet study room near Salim Street.', bookingLink(made('accepted', 'Group study')), 70, false),
    notification('booking_instant', 'New booking', 'Rebaz Kareem booked Your podcast studio (fake), 2 hours.', bookingLink(mine('accepted', 'Rebaz')), 180),
    notification('booking_requested', 'New booking request', 'Lana Hussein wants to book Your workshop room (fake), 1 hour.', bookingLink(mine('pending', 'Lana')), 300),
    notification('booking_timed_out', 'Booking timed out', 'Nobody checked out of your booking at Meeting room with projector, so it was closed automatically.', bookingLink(made('timed_out')), 1440),
    notification('booking_completed', 'Booking completed', 'Your booking at Meeting room with projector is completed.', bookingLink(made('completed')), 3 * 1440),
    notification('booking_declined', 'Request declined', 'Shilan Ahmed declined your request: "The room is being painted that week, sorry!"', bookingLink(made('declined')), 6 * 1440),
    notification('booking_cancelled', 'Booking cancelled', 'You cancelled your booking at Meeting room with projector.', bookingLink(made('cancelled')), 9 * 1440),
    notification('booking_expired', 'Request expired', "Shilan Ahmed didn't answer your request in time.", bookingLink(made('expired')), 12 * 1440),
    notification('deposit_kept', 'Deposit kept', 'Karwan Omer kept your deposit: "A chair was broken."', '/bookings', 14 * 1440),
    notification('booking_missed', 'Booking missed', 'Nobody checked in to your booking at Quiet study room near Salim Street.', '/bookings', 16 * 1440),
    notification('booking_accepted', 'Request accepted', 'Karwan Omer accepted your request for Meeting room with projector.', '/bookings', 18 * 1440),
    // Older ones, so the page has more than one page ("Show more")
    ...Array.from({ length: 14 }, (_, i) =>
      notification('booking_completed', 'Booking completed', `An older booking (#${14 - i}) is completed.`, '/bookings', (20 + i) * 1440),
    ),
  ]
}

// ---------- the endpoints ----------

// GET /notifications?page=&limit=   newest first
export function list(params, query) {
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(50, Number(query.limit) || 20)
  return { items: all().slice((page - 1) * limit, page * limit), total: all().length }
}

// GET /notifications/unread-count
export function unreadCount() {
  return { count: all().filter((n) => !n.readAt).length }
}

// POST /notifications/:id/read
export function read({ id }) {
  const found = all().find((n) => n.id === id)
  if (!found) fail(404, 'Notification not found')
  if (!found.readAt) found.readAt = new Date().toISOString()
  return { notification: found }
}

// POST /notifications/read-all
export function readAll() {
  const now = new Date().toISOString()
  for (const n of all()) if (!n.readAt) n.readAt = now
  return { count: 0 }
}
