// Small display helpers. All times are shown in Sulaimani time,
// whatever time zone the user's computer is set to.
const TIME_ZONE = 'Asia/Baghdad'

// 15000 -> "15,000 IQD"
export function formatPrice(amount) {
  return `${Number(amount).toLocaleString('en-US')} IQD`
}

// "2026-10-07T13:00:00Z" -> "Wed 7 Oct 2026"
export function formatDate(isoString) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatToParts(new Date(isoString))
  const get = (type) => parts.find((p) => p.type === type).value
  // Some browsers write September as "Sept"; keep every month at 3 letters, as in the design.
  return `${get('weekday')} ${get('day')} ${get('month').slice(0, 3)} ${get('year')}`
}

// "2026-10-07T13:00:00Z" -> "Wed 7 Oct"  (formatDate without the year, for lists of upcoming days)
export function formatShortDate(isoString) {
  return formatDate(isoString).slice(0, -5)
}

// "2026-10-07T13:00:00Z" -> "16:00"
export function formatTime(isoString) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(isoString))
}

// ("...T14:00:00Z", "...T19:00:00Z") -> "17:00 – 22:00"
export function formatTimeRange(startIso, endIso) {
  return `${formatTime(startIso)} – ${formatTime(endIso)}`
}

// "2026-09-14T09:00:00Z" -> "September 2026"  (e.g. "Member since September 2026")
export function formatMonthYear(isoString) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, month: 'long', year: 'numeric' }).format(
    new Date(isoString),
  )
}

// A Sulaimani date and hour -> the UTC ISO string the API expects.
//   toUtcIso('2026-10-20', '09:00') -> "2026-10-20T06:00:00.000Z"
//   toUtcIso('2026-10-20', '24:00') -> midnight at the end of that day
export function toUtcIso(date, time) {
  if (time === '24:00') {
    return new Date(new Date(`${date}T00:00:00+03:00`).getTime() + 24 * 60 * 60 * 1000).toISOString()
  }
  return new Date(`${date}T${time}:00+03:00`).toISOString()
}

// The Sulaimani calendar date of a moment, as "YYYY-MM-DD" (now, if no time is given).
export function sulaimaniDate(isoString) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(isoString ? new Date(isoString) : new Date())
}

// A short "when" for lists (chat, notifications): today "18:05", another day "Tue 4 Nov".
export function formatWhen(isoString) {
  return sulaimaniDate(isoString) === sulaimaniDate() ? formatTime(isoString) : formatShortDate(isoString)
}

// "2026-10-20" + 7 -> "2026-10-27"
export function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}

// How many days after today a booking may start (today + 34 = 5 weeks). The backend refuses
// later dates in the search and shows them closed in the calendar.
export const MAX_DAYS_AHEAD = 34

// "+9647701234567" -> "+964 770 123 4567"
export function formatPhone(phone) {
  const match = /^\+964(\d{3})(\d{3})(\d{4})$/.exec(phone || '')
  return match ? `+964 ${match[1]} ${match[2]} ${match[3]}` : phone
}
