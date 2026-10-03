// Small display helpers. All times are shown in Sulaimani time,
// whatever time zone the user's computer is set to.
const TIME_ZONE = 'Asia/Baghdad'

// 15000 -> "15,000 IQD"
export function formatPrice(amount) {
  return `${Number(amount).toLocaleString('en-US')} IQD`
}

// "2026-10-07T13:00:00Z" -> "Tue 7 Oct 2026"
export function formatDate(isoString) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatToParts(new Date(isoString))
  const get = (type) => parts.find((p) => p.type === type).value
  return `${get('weekday')} ${get('day')} ${get('month')} ${get('year')}`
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
