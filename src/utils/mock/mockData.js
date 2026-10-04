// MOCK DATA: fake database used until the backend endpoints exist.
// Delete the whole utils/mock/ folder when every endpoint is real.
//
// The shapes follow the API contract in PLAN.md (camelCase JSON), so pages
// written against this data work unchanged with the real backend.
// Everything lives in memory and resets when the page is refreshed.

// An ISO time `hours` ago, so the queue always looks recent.
function hoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

// A drawn stand-in for a photo of an ID card, so the admin page has something to show.
function fakeIdPhoto(fullName, side) {
  const text = side === 'front' ? fullName : 'Back side'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300">
    <rect width="480" height="300" rx="18" fill="#dfe7f3"/>
    <rect x="24" y="24" width="120" height="150" rx="10" fill="#b9c7dd"/>
    <text x="170" y="70" font-family="sans-serif" font-size="22" font-weight="bold" fill="#1f3864">NATIONAL ID (${side.toUpperCase()})</text>
    <text x="170" y="120" font-family="sans-serif" font-size="20" fill="#16213a">${text}</text>
    <rect x="170" y="150" width="260" height="12" rx="6" fill="#b9c7dd"/>
    <rect x="170" y="180" width="200" height="12" rx="6" fill="#b9c7dd"/>
    <text x="24" y="270" font-family="sans-serif" font-size="16" fill="#566078">Mock image, not a real document</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// Midnight in Sulaimani (UTC+3), `days` from today, as an ISO string.
function sulaimaniMidnight(days) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baghdad' }).format(new Date())
  return new Date(new Date(`${today}T00:00:00+03:00`).getTime() + days * 24 * 60 * 60 * 1000).toISOString()
}

// How many days from today to the first Friday at least `minDays` away.
function daysUntilFriday(minDays) {
  const weekday = new Date(sulaimaniMidnight(minDays)).getTime() + 12 * 60 * 60 * 1000 // midday, same date in UTC
  return minDays + ((5 - new Date(weekday).getUTCDay() + 7) % 7)
}

function addHours(isoString, hours) {
  return new Date(new Date(isoString).getTime() + hours * 60 * 60 * 1000).toISOString()
}

// A drawn stand-in for a photo of a room.
function fakeRoomPhoto(label, color = '#c9d6ea') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420">
    <rect width="640" height="420" fill="${color}"/>
    <rect y="300" width="640" height="120" fill="#a9b8cf"/>
    <rect x="70" y="70" width="170" height="130" rx="6" fill="#eef3fa"/>
    <rect x="360" y="230" width="210" height="90" rx="8" fill="#7f93b3"/>
    <text x="24" y="400" font-family="sans-serif" font-size="22" fill="#1f3864">${label}</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// One mock space with every field of the API's full space object (see PLAN.md, Phase 1.D).
function space(id, ownerId, fields) {
  return {
    id,
    ownerId,
    status: 'draft',
    title: '',
    description: '',
    categoryId: null,
    capacity: null,
    areaM2: null,
    city: 'Sulaimani',
    lat: null,
    lng: null,
    landmark: '',
    addressText: '',
    amenityIds: [],
    extraFeatures: [],
    hourlyPriceIqd: null,
    securityDepositIqd: null,
    paymentTiming: 'start',
    houseRules: '',
    minHours: 1,
    maxHours: 12,
    advanceNoticeHours: 2,
    bufferMinutes: 0,
    photos: [],
    rejectionReason: null,
    ownershipDeclaredAt: null,
    publishedAt: null,
    createdAt: '2026-09-10T09:00:00Z',
    updatedAt: '2026-09-10T09:00:00Z',
    ...fields,
  }
}

// The fields a mock ID submission keeps. The real table also stores who reviewed it.
function idSubmission(id, userId, fullName, status, createdAt, extra = {}) {
  return {
    id,
    userId,
    status, // pending | approved | rejected
    rejectionReason: null,
    createdAt,
    reviewedAt: null,
    idFrontUrl: fakeIdPhoto(fullName, 'front'),
    idBackUrl: fakeIdPhoto(fullName, 'back'),
    ...extra,
  }
}

// Who is logged in is remembered in sessionStorage, so typing a URL or refreshing the page
// doesn't log you out (the real backend's cookie does the same). Everything else still resets.
const LOGIN_KEY = 'roombnb-mock-user-id'

export function rememberLogin(userId) {
  try {
    if (userId) sessionStorage.setItem(LOGIN_KEY, String(userId))
    else sessionStorage.removeItem(LOGIN_KEY)
  } catch {
    // storage blocked (private window): you'll just be logged out on refresh
  }
}

function rememberedLogin() {
  try {
    return Number(sessionStorage.getItem(LOGIN_KEY)) || null
  } catch {
    return null
  }
}

function createMockDb() {
  return {
    currentUserId: rememberedLogin(), // who is "logged in"; the real backend uses the cookie instead

    // The demo accounts listed on the login page. All use the password "password1".
    // `password` exists only here; the mock routes never send it to the page.
    users: [
      {
        id: 1,
        fullName: 'Dara Kamal',
        email: 'renter@roombnb.test',
        password: 'password1',
        phone: '+9647701234567',
        role: 'user',
        emailVerified: true,
        identityStatus: 'unverified',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: '2026-09-14T09:00:00Z',
      },
      {
        id: 2,
        fullName: 'Shilan Omer',
        email: 'owner@roombnb.test',
        password: 'password1',
        phone: '+9647509876543',
        role: 'owner',
        emailVerified: true,
        identityStatus: 'verified',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: '2026-09-02T09:00:00Z',
      },
      {
        id: 3,
        fullName: 'RoomBnB Admin',
        email: 'admin@roombnb.test',
        password: 'password1',
        phone: '+9647711111111',
        role: 'admin',
        emailVerified: true,
        identityStatus: 'unverified',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: '2026-09-01T09:00:00Z',
      },
      // People waiting in the admin's identity queue (not demo logins)
      {
        id: 4,
        fullName: 'Rozhan Aziz',
        email: 'rozhan.aziz@example.com',
        password: 'password1',
        phone: '+9647702223344',
        role: 'user',
        emailVerified: true,
        identityStatus: 'pending',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: '2026-09-20T09:00:00Z',
      },
      {
        id: 5,
        fullName: 'Hawre Omar',
        email: 'hawre.omar@example.com',
        password: 'password1',
        phone: '+9647505556677',
        role: 'user',
        emailVerified: true,
        identityStatus: 'pending',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: '2026-09-22T09:00:00Z',
      },
      {
        id: 6,
        fullName: 'Lana Jalal',
        email: 'lana.jalal@example.com',
        password: 'password1',
        phone: '+9647708889900',
        role: 'user',
        emailVerified: true,
        identityStatus: 'pending',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: '2026-09-25T09:00:00Z',
      },
    ],

    // ID submissions (FR-03). A user can have several: a rejected one, then a new one.
    identityVerifications: [
      idSubmission(1, 2, 'Shilan Omer', 'approved', '2026-09-03T10:00:00Z', { reviewedAt: '2026-09-03T15:00:00Z' }),
      idSubmission(2, 6, 'Lana Jalal', 'rejected', hoursAgo(50), {
        reviewedAt: hoursAgo(30),
        rejectionReason: 'The photo of the back of the ID is blurry. Please retake it in good light.',
      }),
      idSubmission(3, 6, 'Lana Jalal', 'pending', hoursAgo(2)),
      idSubmission(4, 4, 'Rozhan Aziz', 'pending', hoursAgo(5)),
      idSubmission(5, 5, 'Hawre Omar', 'pending', hoursAgo(26)),
    ],

    // The owner demo account's spaces, one per status shown in the dashboard design.
    spaces: [
      space(1, 2, {
        status: 'published',
        title: 'Quiet study room near Salim Street',
        description: 'A bright, quiet room on the second floor with a large table for up to six people. Good for group study and small meetings.',
        categoryId: 2,
        capacity: 6,
        areaM2: 24,
        lat: 35.5613,
        lng: 45.4373,
        landmark: 'Opposite the main gate of the Family Mall',
        addressText: 'Salim Street, Zagros building, 2nd floor',
        amenityIds: [1, 3, 6, 7],
        extraFeatures: ['Printer on request', 'Tea and water'],
        hourlyPriceIqd: 15000,
        securityDepositIqd: 25000,
        houseRules: 'No smoking. No food at the study table. Please keep noise low.',
        minHours: 2,
        maxHours: 6,
        advanceNoticeHours: 3,
        bufferMinutes: 30,
        photos: [
          { id: 1, url: fakeRoomPhoto('Study room – table'), position: 0 },
          { id: 2, url: fakeRoomPhoto('Study room – window', '#d6e2d0'), position: 1 },
        ],
        ownershipDeclaredAt: '2026-09-12T09:00:00Z',
        publishedAt: '2026-09-20T12:00:00Z',
      }),
      space(2, 2, {
        status: 'visit_scheduled',
        title: 'Podcast studio – Bakhtiary',
        description: 'Sound-treated room with two microphones and a mixing desk.',
        categoryId: 4,
        capacity: 4,
        areaM2: 16,
        lat: 35.5555,
        lng: 45.4211,
        landmark: 'Behind Bakhtiary petrol station',
        addressText: 'Bakhtiary, street 40, house 12',
        amenityIds: [1, 4, 7],
        hourlyPriceIqd: 25000,
        photos: [{ id: 3, url: fakeRoomPhoto('Podcast studio', '#e5d6ea'), position: 0 }],
        ownershipDeclaredAt: '2026-10-01T09:00:00Z',
      }),
      space(3, 2, {
        status: 'awaiting_visit',
        title: 'Training hall – Raparin',
        description: 'A large hall with a projector and rows of chairs.',
        categoryId: 6,
        capacity: 30,
        areaM2: 90,
        lat: 35.5702,
        lng: 45.4466,
        landmark: 'Next to Raparin park',
        hourlyPriceIqd: 40000,
        amenityIds: [1, 2, 6, 7, 9],
        photos: [{ id: 4, url: fakeRoomPhoto('Training hall', '#eadfcf'), position: 0 }],
        ownershipDeclaredAt: '2026-10-02T09:00:00Z',
      }),
      space(4, 2, {
        status: 'draft',
        title: 'Rooftop party hall',
        categoryId: 3,
      }),
      space(5, 2, {
        status: 'rejected',
        title: 'Meeting room – Azadi',
        description: 'Meeting room with a big screen.',
        categoryId: 1,
        capacity: 10,
        areaM2: 20,
        lat: 35.5641,
        lng: 45.4302,
        landmark: 'Azadi street, above the pharmacy',
        hourlyPriceIqd: 20000,
        photos: [{ id: 5, url: fakeRoomPhoto('Meeting room', '#d0dfe0'), position: 0 }],
        rejectionReason: 'The room is much smaller than the photos show.',
        ownershipDeclaredAt: '2026-09-25T09:00:00Z',
      }),
    ],
    nextPhotoId: 6,

    // Weekly opening hours (FR-08). dayOfWeek: 0 = Sunday … 6 = Saturday. Times are Sulaimani time.
    // The study room (space 1) matches the design: Sun–Thu 17–22, Fri closed, Sat 10–14 and 17–22.
    availabilityRules: [
      ...[0, 1, 2, 3, 4].map((day) => ({ spaceId: 1, dayOfWeek: day, startTime: '17:00', endTime: '22:00' })),
      { spaceId: 1, dayOfWeek: 6, startTime: '10:00', endTime: '14:00' },
      { spaceId: 1, dayOfWeek: 6, startTime: '17:00', endTime: '22:00' },
      ...[0, 1, 2, 3, 4, 5, 6].map((day) => ({ spaceId: 2, dayOfWeek: day, startTime: '10:00', endTime: '20:00' })),
    ],

    // Blocked periods and extra hours, a week or two ahead so they always look upcoming.
    availabilityExceptions: [
      {
        id: 1,
        spaceId: 1,
        kind: 'blocked',
        startsAt: sulaimaniMidnight(8),
        endsAt: sulaimaniMidnight(9),
        note: 'Family event',
      },
      {
        id: 2,
        spaceId: 1,
        kind: 'extra',
        // On a Friday, the study room's closed day, so the extra hours don't overlap its weekly hours.
        startsAt: addHours(sulaimaniMidnight(daysUntilFriday(8)), 9),
        endsAt: addHours(sulaimaniMidnight(daysUntilFriday(8)), 13),
        note: 'Exam week',
      },
    ],
    nextExceptionId: 3,

    // The admin's weekly office hours for verification visits (FR-04), Sulaimani time.
    // Each range has one visit type and is cut into 30-minute visits. dayOfWeek: 0 = Sunday.
    visitHours: [
      ...[0, 1, 2, 3, 4].map((day) => ({ dayOfWeek: day, startTime: '10:00', endTime: '12:00', mode: 'in_person' })),
      ...[0, 1, 2, 3, 4, 5, 6].map((day) => ({ dayOfWeek: day, startTime: '15:00', endTime: '17:00', mode: 'video' })),
    ],

    // Booked visits. status: scheduled | approved | rejected | cancelled.
    // A time is taken while a visit that isn't cancelled starts then.
    visits: [
      {
        id: 1,
        spaceId: 2, // the podcast studio, which is "visit_scheduled"
        startsAt: addHours(sulaimaniMidnight(1), 16), // tomorrow 16:00, inside the daily video hours
        endsAt: addHours(sulaimaniMidnight(1), 16.5),
        mode: 'video',
        meetingLink: 'https://meet.google.com/abc-defg-hij',
        status: 'scheduled',
        spaceExists: null,
        matchesPhotos: null,
        capacityRealistic: null,
        notes: '',
        completedAt: null,
      },
    ],
    nextVisitId: 2,

    categories: [
      { id: 1, name: 'Meeting room', slug: 'meeting-room' },
      { id: 2, name: 'Study room', slug: 'study-room' },
      { id: 3, name: 'Party or event hall', slug: 'party-hall' },
      { id: 4, name: 'Podcast or recording studio', slug: 'podcast-studio' },
      { id: 5, name: 'Photo or video studio', slug: 'photo-studio' },
      { id: 6, name: 'Training or workshop room', slug: 'training-room' },
      { id: 7, name: 'Music room', slug: 'music-room' },
    ],

    amenities: [
      { id: 1, name: 'Wi-Fi', slug: 'wifi' },
      { id: 2, name: 'Projector', slug: 'projector' },
      { id: 3, name: 'Whiteboard', slug: 'whiteboard' },
      { id: 4, name: 'Sound insulation', slug: 'sound-insulation' },
      { id: 5, name: 'Lighting equipment', slug: 'lighting' },
      { id: 6, name: 'Tables and chairs', slug: 'tables-chairs' },
      { id: 7, name: 'Air conditioning', slug: 'air-conditioning' },
      { id: 8, name: 'Kitchen access', slug: 'kitchen' },
      { id: 9, name: 'Parking', slug: 'parking' },
      { id: 10, name: 'Accessible entrance', slug: 'accessible' },
    ],
  }
}

export let db = createMockDb()

// Used by tests to start every test from the same data, logged out.
export function resetMockDb() {
  rememberLogin(null)
  db = createMockDb()
}
