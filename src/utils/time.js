// Helpers for weekly hours ("17:00"–"22:00" style times, Sulaimani time),
// used by the owner's availability page and the admin's visit office hours.

// "00:00", "00:30" … "24:00": times go in 30-minute steps and never cross midnight.
const TIMES = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

// Options for <Select>: a start can be 00:00 … 23:30, an end 00:30 … 24:00.
export const START_OPTIONS = TIMES.slice(0, 48).map((t) => ({ value: t, label: t }))
export const END_OPTIONS = TIMES.slice(1).map((t) => ({ value: t, label: t }))

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// "17:30" -> 1050 (minutes after midnight); "24:00" -> 1440
export function minutesOf(time) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

// 1170 -> "19:30"
export function timeOf(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

// Do two { startTime, endTime } ranges on the same day overlap? Touching (12:00–14:00 and 14:00–16:00) is fine.
export function rangesOverlap(a, b) {
  return minutesOf(a.startTime) < minutesOf(b.endTime) && minutesOf(b.startTime) < minutesOf(a.endTime)
}
