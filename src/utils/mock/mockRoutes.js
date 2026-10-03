// MOCK ROUTES: fake versions of the backend endpoints.
// Delete the whole utils/mock/ folder when every endpoint is real.
//
// When the backend finishes an endpoint, delete its entry from `routes` below.
// apiCall then finds no mock for that URL and calls the real API instead.

import { db, rememberLogin } from './mockData'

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
      // Registering also logs you in. (A new account is lost on refresh, like all mock changes,
      // so after a refresh you are logged out again.)
      db.currentUserId = user.id
      rememberLogin(user.id)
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
      rememberLogin(user.id)
      return { user: publicUser(user) }
    },
  },
  {
    method: 'post',
    path: '/auth/logout',
    handler: () => {
      db.currentUserId = null
      rememberLogin(null)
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

  // ---------- Phase 1.C: owner identity verification ----------
  {
    method: 'get',
    path: '/verification/identity',
    handler: () => {
      const latest = latestSubmission(currentUser().id)
      return { verification: latest ? ownView(latest) : null }
    },
  },
  {
    method: 'post',
    path: '/verification/identity',
    handler: ({ data }) => {
      const user = currentUser()
      if (!user.emailVerified) fail(403, 'Confirm your email first.')
      if (user.identityStatus === 'pending') fail(409, 'Your ID is already being reviewed.')
      if (user.identityStatus === 'verified') fail(409, 'Your ID is already verified.')
      const front = data.get('idFront')
      const back = data.get('idBack')
      if (!front || !back) fail(400, 'Upload both sides of your ID.')

      const submission = {
        id: db.identityVerifications.length + 1,
        userId: user.id,
        status: 'pending',
        rejectionReason: null,
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        // Local preview URLs stand in for the private storage links
        idFrontUrl: URL.createObjectURL ? URL.createObjectURL(front) : 'front.jpg',
        idBackUrl: URL.createObjectURL ? URL.createObjectURL(back) : 'back.jpg',
      }
      db.identityVerifications.push(submission)
      user.identityStatus = 'pending'
      return { verification: ownView(submission) }
    },
  },
  {
    method: 'get',
    path: '/admin/identity',
    handler: ({ query }) => {
      currentAdmin()
      const status = query.status || 'pending'
      const items = db.identityVerifications.filter((v) => v.status === status)
      // Pending: oldest first, so nobody waits forever. Decided ones: newest decision first.
      if (status === 'pending') items.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      else items.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))
      return { items: items.map(adminListView), total: items.length }
    },
  },
  {
    method: 'get',
    path: '/admin/identity/:id',
    handler: ({ params }) => {
      currentAdmin()
      return { verification: adminDetailView(findSubmission(params.id)) }
    },
  },
  {
    method: 'post',
    path: '/admin/identity/:id/approve',
    handler: ({ params }) => {
      currentAdmin()
      const submission = findSubmission(params.id)
      if (submission.status !== 'pending') fail(409, 'This submission was already reviewed.')
      submission.status = 'approved'
      submission.reviewedAt = new Date().toISOString()
      db.users.find((u) => u.id === submission.userId).identityStatus = 'verified'
      return { verification: adminDetailView(submission) }
    },
  },
  {
    method: 'post',
    path: '/admin/identity/:id/reject',
    handler: ({ params, data }) => {
      currentAdmin()
      const submission = findSubmission(params.id)
      if (submission.status !== 'pending') fail(409, 'This submission was already reviewed.')
      if (!data.reason || !data.reason.trim()) fail(400, 'Please fix the highlighted fields.', { reason: 'Write a reason.' })
      submission.status = 'rejected'
      submission.rejectionReason = data.reason.trim()
      submission.reviewedAt = new Date().toISOString()
      db.users.find((u) => u.id === submission.userId).identityStatus = 'rejected'
      return { verification: adminDetailView(submission) }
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

// The logged-in user if they are an admin; 403 otherwise.
function currentAdmin() {
  const user = currentUser()
  if (user.role !== 'admin') fail(403, 'Only admins can do this.')
  return user
}

function findSubmission(id) {
  const submission = db.identityVerifications.find((v) => v.id === Number(id))
  if (!submission) fail(404, 'Submission not found.')
  return submission
}

function latestSubmission(userId) {
  const mine = db.identityVerifications.filter((v) => v.userId === userId)
  return mine[mine.length - 1] || null
}

// What the owner sees about their own submission (never the photo links).
function ownView(submission) {
  const { id, status, rejectionReason, createdAt, reviewedAt } = submission
  return { id, status, rejectionReason, createdAt, reviewedAt }
}

// One row of the admin queue.
function adminListView(submission) {
  const user = db.users.find((u) => u.id === submission.userId)
  const earlier = db.identityVerifications.filter((v) => v.userId === user.id && v.id < submission.id)
  return {
    ...ownView(submission),
    isResubmission: earlier.length > 0,
    user: { id: user.id, fullName: user.fullName, email: user.email },
  }
}

// One submission opened by the admin: the row, more about the user, the last rejection and the photo links.
function adminDetailView(submission) {
  const user = db.users.find((u) => u.id === submission.userId)
  const earlier = db.identityVerifications.filter((v) => v.userId === user.id && v.id < submission.id)
  const lastRejected = earlier.filter((v) => v.status === 'rejected').pop()
  return {
    ...adminListView(submission),
    previousRejectionReason: lastRejected ? lastRejected.rejectionReason : null,
    idFrontUrl: submission.idFrontUrl,
    idBackUrl: submission.idBackUrl,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      emailVerified: user.emailVerified,
      profilePhotoUrl: user.profilePhotoUrl,
      createdAt: user.createdAt,
    },
  }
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
