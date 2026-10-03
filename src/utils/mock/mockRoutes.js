// MOCK ROUTES: fake versions of the backend endpoints.
// Delete the whole utils/mock/ folder when every endpoint is real.
//
// When the backend finishes an endpoint, delete its entry from `routes` below.
// apiCall then finds no mock for that URL and calls the real API instead.

import { db } from './mockData'

const MOCK_DELAY_MS = import.meta.env.MODE === 'test' ? 0 : 300

// Each route: method, path (":name" matches one URL segment) and a handler.
// A handler receives { params, data, query } and returns the response body,
// or calls fail(status, message, fields) to return an error like the backend would.
const routes = [
  // ---------- Phase 1.B: auth ----------
  {
    method: 'post',
    path: '/auth/register',
    handler: ({ data }) => {
      if (db.users.some((u) => u.email === data.email.toLowerCase())) {
        fail(400, 'Please fix the highlighted fields.', { email: 'An account with this email already exists.' })
      }
      const user = {
        id: db.users.length + 1,
        fullName: data.fullName,
        email: data.email.toLowerCase(),
        password: data.password,
        phone: data.phone,
        role: 'user',
        emailVerified: true, // mock only: no email is sent, so new accounts are confirmed at once
        identityStatus: 'unverified',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: new Date().toISOString(),
      }
      db.users.push(user)
      db.currentUserId = user.id // registering also logs you in
      return { user: publicUser(user) }
    },
  },
  {
    method: 'post',
    path: '/auth/login',
    handler: ({ data }) => {
      const user = db.users.find((u) => u.email === data.email.toLowerCase() && u.password === data.password)
      if (!user) fail(401, 'Wrong email or password.')
      db.currentUserId = user.id
      return { user: publicUser(user) }
    },
  },
  {
    method: 'post',
    path: '/auth/logout',
    handler: () => {
      db.currentUserId = null
      return { ok: true }
    },
  },
  { method: 'get', path: '/auth/me', handler: () => ({ user: publicUser(currentUser()) }) },
  {
    method: 'post',
    path: '/auth/verify-email',
    handler: ({ data }) => {
      if (data.token === 'expired') fail(400, 'This link has expired. Log in and ask for a new one.')
      const user = db.users.find((u) => u.id === db.currentUserId)
      if (user) user.emailVerified = true
      return { ok: true }
    },
  },
  {
    method: 'post',
    path: '/auth/resend-verification',
    handler: () => {
      currentUser()
      return { ok: true }
    },
  },
  { method: 'post', path: '/auth/forgot-password', handler: () => ({ ok: true }) },
  {
    method: 'post',
    path: '/auth/reset-password',
    handler: ({ data }) => {
      if (data.token === 'expired') fail(400, 'This link has expired. Ask for a new one.')
      return { ok: true }
    },
  },

  // ---------- Phase 1.B: profile ----------
  {
    method: 'patch',
    path: '/users/me',
    handler: ({ data }) => {
      const user = currentUser()
      user.fullName = data.fullName
      user.phone = data.phone
      return { user: publicUser(user) }
    },
  },
  {
    method: 'post',
    path: '/users/me/photo',
    handler: ({ data }) => {
      const user = currentUser()
      const photo = data.get('photo')
      // A local preview URL stands in for the uploaded file's address.
      user.profilePhotoUrl = URL.createObjectURL ? URL.createObjectURL(photo) : 'photo.jpg'
      return { user: publicUser(user) }
    },
  },
  {
    method: 'patch',
    path: '/users/me/password',
    handler: ({ data }) => {
      const user = currentUser()
      if (data.currentPassword !== user.password) {
        fail(400, 'Please fix the highlighted fields.', { currentPassword: 'This is not your current password.' })
      }
      user.password = data.newPassword
      return { ok: true }
    },
  },

  // ---------- Phase 1.D: listings ----------
  { method: 'get', path: '/categories', handler: () => ({ items: db.categories }) },
  { method: 'get', path: '/amenities', handler: () => ({ items: db.amenities }) },
]

// The logged-in user, or a 401 like the backend gives without a valid cookie.
function currentUser() {
  const user = db.users.find((u) => u.id === db.currentUserId)
  if (!user) fail(401, 'Please log in.')
  return user
}

// A copy of the user without the password, which the real API never sends.
function publicUser(user) {
  const copy = { ...user }
  delete copy.password
  return copy
}

// Throws the same kind of error apiCall throws for a real failed request.
export function fail(status, message, fields = {}) {
  const error = new Error(message)
  error.status = status
  error.fields = fields
  throw error
}

// Returns a function that runs the matching mock, or null if there is no mock for this URL.
export function findMockHandler(method, url) {
  const path = url.split('?')[0]
  for (const route of routes) {
    if (route.method !== method.toLowerCase()) continue
    const params = matchPath(route.path, path)
    if (params) {
      return async (data, query) => {
        await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS))
        // Copy the result so pages can't accidentally change the fake database.
        return structuredClone(route.handler({ params, data, query: query || {} }))
      }
    }
  }
  return null
}

// matchPath('/spaces/:id', '/spaces/7') -> { id: '7' };  no match -> null
function matchPath(pattern, path) {
  const patternParts = pattern.split('/')
  const pathParts = path.split('/')
  if (patternParts.length !== pathParts.length) return null

  const params = {}
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i].startsWith(':')) params[patternParts[i].slice(1)] = pathParts[i]
    else if (patternParts[i] !== pathParts[i]) return null
  }
  return params
}
