// MOCK DATA: fake database used until the backend endpoints exist.
// Delete the whole utils/mock/ folder when every endpoint is real.
//
// The shapes follow the API contract in PLAN.md (camelCase JSON), so pages
// written against this data work unchanged with the real backend.
// Everything lives in memory and resets when the page is refreshed.

function createMockDb() {
  return {
    currentUserId: null, // who is "logged in"; the real backend uses the cookie instead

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
