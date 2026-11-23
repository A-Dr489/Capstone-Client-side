import axios from 'axios'
import { findMockRoute } from './mock/mockRoutes' // MOCK: delete the mock routes as the backend builds them

// One Axios instance for the whole app.
// - withCredentials: the browser sends the httpOnly login cookie with every request.
// - X-Requested-With: the backend refuses changing requests without it (CSRF protection).
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
})

// Every request in the app goes through this function.
//   apiCall('get', '/spaces/mine')
//   apiCall('post', '/auth/login', { email, password })
//   apiCall('get', '/search', null, { lat: 35.56, lng: 45.43 })   <- 4th argument = query string
// For file uploads, pass a FormData object as `data`.
// Returns the response body. On failure it throws an Error with a readable
// `message`, plus `status` (HTTP code) and `fields` (per-field validation errors).
export default async function apiCall(method, url, data, params) {
  // MOCK: start. With VITE_USE_MOCKS=true, the endpoints listed in src/utils/mock/mockRoutes.js
  // (ones the backend hasn't built yet) are answered there after a short delay, like the network.
  // Everything else is real.
  const mockRoute = import.meta.env.VITE_USE_MOCKS === 'true' && findMockRoute(method, url)
  if (mockRoute) {
    await new Promise((resolve) => setTimeout(resolve, 300))
    return mockRoute(params, data)
  }
  // MOCK: end

  try {
    const response = await api.request({ method, url, data, params })
    return response.data
  } catch (err) {
    const error = toReadableError(err)
    // 401 anywhere except the login/session calls themselves means the session ended
    // (expired, or revoked on another device). AuthContext listens and logs the user out here too.
    if (error.status === 401 && !url.startsWith('/auth/')) window.dispatchEvent(new Event(SESSION_ENDED))
    throw error
  }
}

// The name of the window event sent when the backend says the session is over.
// (AuthContext listens for it by this same name.)
export const SESSION_ENDED = 'roombnb:session-ended'

function toReadableError(err) {
  let message = 'Something went wrong. Please try again.'
  if (!err.response) message = 'Cannot reach the server. Check your internet connection.'
  else if (err.response.data && err.response.data.error) message = err.response.data.error
  else if (err.response.status === 413) message = 'This file is too large to upload.'

  // `fields._` (Sprint 4, e.g. "You can't change an admin's account.") belongs to no input: it becomes
  // the message shown above the form, so the pages that show `message` when `fields` is empty show it.
  const { _: general, ...fields } = (err.response && err.response.data && err.response.data.fields) || {}
  const error = new Error(general || message)
  error.status = err.response ? err.response.status : 0
  error.fields = fields
  return error
}
