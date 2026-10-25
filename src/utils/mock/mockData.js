import { sulaimaniDate, toUtcIso } from '../format'

// Fake data for the Sprint 2 mock routes (mockRoutes.js). It is built once when the app loads and is
// the same every time (a fixed random seed). Bookings are placed relative to today, so the calendar
// always has something to show. Nothing here is ever changed: the Sprint 2 endpoints only read.

// The same ids and names as the real /api/categories and /api/amenities, so the filters
// (which load those lists from the real backend) match the fake spaces.
export const CATEGORIES = [
  { id: 1, name: 'Meeting room' },
  { id: 2, name: 'Study room' },
  { id: 3, name: 'Party or event hall' },
  { id: 4, name: 'Podcast or recording studio' },
  { id: 5, name: 'Photo or video studio' },
  { id: 6, name: 'Training or workshop room' },
  { id: 7, name: 'Music room' },
]

export const AMENITIES = [
  { id: 1, name: 'Wi-Fi' },
  { id: 2, name: 'Projector' },
  { id: 3, name: 'Whiteboard' },
  { id: 4, name: 'Sound insulation' },
  { id: 5, name: 'Lighting equipment' },
  { id: 6, name: 'Tables and chairs' },
  { id: 7, name: 'Air conditioning' },
  { id: 8, name: 'Kitchen access' },
  { id: 9, name: 'Parking' },
  { id: 10, name: 'Accessible entrance' },
]

// A tiny seeded random generator (mulberry32), so the fake data never changes between reloads.
let seed = 20261016
function random() {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const between = (min, max) => min + Math.floor(random() * (max - min + 1))
const pick = (list) => list[Math.floor(random() * list.length)]

// "YYYY-MM-DD" + n days
export function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}

const OWNERS = [
  { id: 'mock-user-1', fullName: 'Shilan Ahmed', memberSince: '2026-09-14T09:00:00Z' },
  { id: 'mock-user-2', fullName: 'Karwan Omer', memberSince: '2026-09-20T12:00:00Z' },
  { id: 'mock-user-3', fullName: 'Dilan Hassan', memberSince: '2026-09-28T08:30:00Z' },
  { id: 'mock-user-4', fullName: 'Rebwar Aziz', memberSince: '2026-10-01T10:00:00Z' },
  { id: 'mock-user-5', fullName: 'Noor Kareem', memberSince: '2026-10-03T15:00:00Z' },
  { id: 'mock-user-6', fullName: 'Ali Jabbar', memberSince: '2026-10-05T11:00:00Z' },
].map((owner) => ({ ...owner, profilePhotoUrl: null }))

const CITIES = [
  {
    name: 'Sulaimani', lat: 35.5613, lng: 45.4373, count: 30, owners: [0, 1, 2],
    areas: ['Bakhtiary', 'Salim Street', 'Azadi', 'Raparin', 'Sarchinar', 'Kaziwa', 'Shorsh', 'Zargatan', 'Majid Bag', 'Tooy Malik'],
  },
  {
    name: 'Erbil', lat: 36.1912, lng: 44.0092, count: 10, owners: [3, 4],
    areas: ['Ankawa', 'Empire', 'Italian Village', 'Gulan', 'Dream City', '100m Street'],
  },
  {
    name: 'Baghdad', lat: 33.3152, lng: 44.3661, count: 8, owners: [5],
    areas: ['Karrada', 'Mansour', 'Jadriya', 'Zayouna', 'Adhamiya', 'Saadoun'],
  },
]

// Per category: title starts, capacity range, price range (IQD per hour) and a photo colour.
const KINDS = {
  1: { titles: ['Quiet meeting room', 'Boardroom', 'Small meeting room'], capacity: [6, 14], price: [15, 35], colour: '#1f3864' },
  2: { titles: ['Study room', 'Silent study corner', 'Group study room'], capacity: [1, 6], price: [5, 10], colour: '#2e7d32' },
  3: { titles: ['Rooftop party hall', 'Event hall', 'Garden hall'], capacity: [30, 120], price: [50, 150], colour: '#ad1457' },
  4: { titles: ['Podcast studio', 'Recording booth'], capacity: [2, 4], price: [20, 40], colour: '#6a1b9a' },
  5: { titles: ['Photo studio with lights', 'Video studio'], capacity: [3, 10], price: [25, 50], colour: '#ef6c00' },
  6: { titles: ['Training room', 'Workshop room'], capacity: [10, 30], price: [30, 60], colour: '#00838f' },
  7: { titles: ['Rehearsal room', 'Music room'], capacity: [3, 8], price: [15, 25], colour: '#4e342e' },
}

// Weekly hours templates (dayOfWeek 0 = Sunday).
const WEEK_TEMPLATES = [
  [0, 1, 2, 3, 4].map((day) => ({ dayOfWeek: day, startTime: '09:00', endTime: '21:00' })),
  [0, 1, 2, 3, 4, 5, 6].map((day) => ({ dayOfWeek: day, startTime: '17:00', endTime: '23:00' })),
  [4, 5, 6].map((day) => ({ dayOfWeek: day, startTime: '12:00', endTime: '24:00' })),
  [0, 1, 2, 3, 4, 5, 6].map((day) => ({ dayOfWeek: day, startTime: '10:00', endTime: '22:00' })),
  [0, 1, 2, 3, 4, 6].flatMap((day) => [
    { dayOfWeek: day, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: day, startTime: '14:00', endTime: '20:00' },
  ]),
]

const REVIEW_TEXTS = [
  [5, 'Clean, quiet and exactly like the photos. The owner was very helpful.'],
  [5, 'Perfect for our team meeting. Fast Wi-Fi and good coffee nearby.'],
  [4, 'Good space for the price. Parking was a bit hard to find.'],
  [4, 'Nice room, the air conditioning was a bit loud.'],
  [3, 'It was fine, but smaller than it looked in the pictures.'],
  [5, 'We will book again. Easy check-in and a friendly owner.'],
  [4, 'Great location, easy to find with the map pin.'],
]
const RENTERS = ['Sara M.', 'Hawre K.', 'Lana A.', 'Mohammed S.', 'Zhino R.', 'Ahmed T.', 'Bnar F.']

// A plain coloured picture with a label, standing in for an uploaded photo.
function photoUrl(colour, label, number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colour}"/><stop offset="1" stop-color="${colour}" stop-opacity="0.55"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#g)"/>
<rect x="250" y="250" width="300" height="160" rx="10" fill="#fff" fill-opacity="0.18"/>
<text x="400" y="320" font-family="sans-serif" font-size="34" fill="#fff" text-anchor="middle">${label}</text>
<text x="400" y="372" font-family="sans-serif" font-size="22" fill="#fff" fill-opacity="0.85" text-anchor="middle">Mock photo ${number}</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// Today in Sulaimani, when the app was loaded. Bookings and reviews are placed around it.
const TODAY = sulaimaniDate()

function makeSpace(number, city, index) {
  const categoryId = between(1, 7)
  const kind = KINDS[categoryId]
  const area = city.areas[index % city.areas.length]
  const title = `${pick(kind.titles)} – ${area}`
  // Most spaces within about 6 km of the centre, every fourth one further out (8–18 km), to try the radius filter.
  const distanceKm = index % 4 === 3 ? 8 + random() * 10 : random() * 6
  const angle = random() * 2 * Math.PI
  const lat = city.lat + (distanceKm / 111) * Math.cos(angle)
  const lng = city.lng + (distanceKm / (111 * Math.cos((city.lat * Math.PI) / 180))) * Math.sin(angle)
  const rules = pick(WEEK_TEMPLATES)
  const minHours = pick([1, 1, 2])

  const reviews = Array.from({ length: pick([0, 0, 1, 2, 3, 5]) }, (_, i) => {
    const [rating, comment] = pick(REVIEW_TEXTS)
    return {
      id: `mock-review-${number}-${i + 1}`,
      rating,
      comment,
      renterName: pick(RENTERS),
      renterPhoto: null,
      createdAt: toUtcIso(addDays(TODAY, -between(3, 60)), '18:00'),
    }
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  // One or two accepted bookings on some of the next 7 days, inside the weekly hours.
  const bookings = []
  for (let day = 0; day < 7; day++) {
    const date = addDays(TODAY, day)
    const open = rules.filter((rule) => rule.dayOfWeek === new Date(`${date}T00:00:00Z`).getUTCDay())
    if (!open.length || random() < 0.45) continue
    const rule = pick(open)
    const startHour = between(Number(rule.startTime.slice(0, 2)), Number(rule.endTime.slice(0, 2)) - 2)
    const hours = between(1, 2)
    bookings.push({
      startsAt: toUtcIso(date, `${String(startHour).padStart(2, '0')}:00`),
      endsAt: toUtcIso(date, `${String(startHour + hours).padStart(2, '0')}:00`),
    })
  }

  // Every fifth space is closed on the day after tomorrow; every seventh has extra hours that evening.
  const exceptions = []
  if (number % 5 === 0) {
    exceptions.push({ kind: 'blocked', startsAt: toUtcIso(addDays(TODAY, 2), '00:00'), endsAt: toUtcIso(addDays(TODAY, 3), '00:00') })
  }
  if (number % 7 === 0) {
    exceptions.push({ kind: 'extra', startsAt: toUtcIso(addDays(TODAY, 1), '06:00'), endsAt: toUtcIso(addDays(TODAY, 1), '08:00') })
  }

  const amenityIds = AMENITIES.map((a) => a.id).filter(() => random() < 0.45)

  return {
    id: `mock-space-${number}`,
    ownerId: OWNERS[pick(city.owners)].id,
    status: 'published',
    title,
    description:
      `A ${kind.titles[0].toLowerCase()} in ${area}, ${city.name}, available by the hour. ` +
      'Bright, clean and easy to reach, with the entrance marked on the map. This is fake data for testing.',
    categoryId,
    capacity: between(kind.capacity[0], kind.capacity[1]),
    areaM2: between(12, 120),
    city: city.name,
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    landmark: `Next to ${pick(['the blue pharmacy', 'Family Mall', 'the main mosque', 'a bakery', 'the park gate'])}`,
    addressText: `${area}, building ${between(2, 90)}, floor ${between(0, 4)}`,
    amenityIds,
    extraFeatures: random() < 0.5 ? ['Tea and water', 'Phone charger'] : [],
    hourlyPriceIqd: between(kind.price[0], kind.price[1]) * 1000,
    securityDepositIqd: pick([0, 0, 25000, 50000]),
    paymentTiming: pick(['start', 'end']),
    houseRules: random() < 0.7 ? 'No smoking. Please leave the room as you found it.' : null,
    minHours,
    maxHours: pick([4, 8, 12]),
    advanceNoticeHours: pick([0, 1, 2]),
    bufferMinutes: pick([0, 30, 60]),
    photos: [1, 2, 3].map((n) => ({
      id: `mock-photo-${number}-${n}`,
      url: photoUrl(kind.colour, CATEGORIES[categoryId - 1].name, n),
      position: n - 1,
    })),
    avgRating: reviews.length ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10 : null,
    reviewCount: reviews.length,
    publishedAt: toUtcIso(addDays(TODAY, -between(1, 20)), '12:00'),
    rules,
    exceptions,
    bookings,
    reviews,
  }
}

function makeSpaces() {
  const spaces = []
  for (const city of CITIES) {
    for (let i = 0; i < city.count; i++) spaces.push(makeSpace(spaces.length + 1, city, i))
  }
  // Two spaces that are not public: they must never appear in search, and their pages answer 404.
  spaces[0].status = 'paused'
  spaces[1].status = 'draft'
  return spaces
}

export const db = { owners: OWNERS, spaces: makeSpaces() }
