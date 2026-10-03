import axios from 'axios'
import { findMockHandler } from './mock/mockRoutes' // MOCK: delete this line when the mocks are removed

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
//   apiCall('get', '/search', null, { lat, lng })   <- 4th argument = query string
// For file uploads, pass a FormData object as `data`.
// Returns the response body. On failure it throws an Error with a readable
// `message`, plus `status` (HTTP code) and `fields` (per-field validation errors).
export default async function apiCall(method, url, data, params) {
  // MOCK: start. Delete this block when the mocks are removed.
  if (import.meta.env.VITE_USE_MOCKS === 'true') {
    const mockHandler = findMockHandler(method, url)
    if (mockHandler) return mockHandler(data, params)
  }
  // MOCK: end

  try {
    const response = await api.request({ method, url, data, params })
    return response.data
  } catch (err) {
    throw toReadableError(err)
  }
}

function toReadableError(err) {
  let message = 'Something went wrong. Please try again.'
  if (!err.response) message = 'Cannot reach the server. Check your internet connection.'
  else if (err.response.data && err.response.data.error) message = err.response.data.error

  const error = new Error(message)
  error.status = err.response ? err.response.status : 0
  error.fields = (err.response && err.response.data && err.response.data.fields) || {}
  return error
}
