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
  { method: 'get', path: '/categories', handler: () => ({ items: db.categories }) },
  { method: 'get', path: '/amenities', handler: () => ({ items: db.amenities }) },
]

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
