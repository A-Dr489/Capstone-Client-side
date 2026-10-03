// MOCK DATA: fake database used until the backend endpoints exist.
// Delete the whole utils/mock/ folder when every endpoint is real.
//
// The shapes follow the API contract in PLAN.md (camelCase JSON), so pages
// written against this data work unchanged with the real backend.
// Everything lives in memory and resets when the page is refreshed.

function createMockDb() {
  return {
    currentUserId: null, // who is "logged in"; the real backend uses the cookie instead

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

// Used by tests to start every test from the same data.
export function resetMockDb() {
  db = createMockDb()
}
