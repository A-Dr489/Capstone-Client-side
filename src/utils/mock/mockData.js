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
