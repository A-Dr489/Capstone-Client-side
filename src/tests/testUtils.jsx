// Helpers shared by the page tests.
// A test file that uses fakeApi must first replace apiCall with a fake, at the top of the file:
//   vi.mock('<relative path>/utils/apiCall', () => ({ default: vi.fn() }))
import { act, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import apiCall from '../utils/apiCall'
import App from '../App'
import { emitSocket as emit } from './socketStub'

// Sends a live event to the app, as the backend would over the socket (setupTests.js replaces the
// real connection):  emitSocket('message:new', { conversationId: 'c1', message: {…} })
export function emitSocket(event, data) {
  act(() => emit(event, data))
}

// Sample users in the same shape as GET /api/auth/me.
const baseUser = {
  phone: '+9647701234567',
  emailVerified: true,
  profilePhotoUrl: null,
  lateCancellations: 0,
  createdAt: '2026-09-14T09:00:00Z',
}
export const renter = { ...baseUser, id: 1, fullName: 'Dara Kamal', email: 'renter@roombnb.test', role: 'user' }
export const owner = { ...baseUser, id: 2, fullName: 'Shilan Omer', email: 'owner@roombnb.test', role: 'owner' }
export const admin = { ...baseUser, id: 3, fullName: 'RoomBnB Admin', email: 'admin@roombnb.test', role: 'admin' }

// Makes the fake apiCall answer like the backend would.
//   fakeApi({ 'get /auth/me': { user: renter }, 'post /auth/login': (data) => ({ user: owner }) })
// A value is returned as the response body; a function is called with (request body, query params).
// A request with no answer fails with 401, like a request without a login cookie.
export function fakeApi(answers) {
  apiCall.mockReset()
  apiCall.mockImplementation(async (method, url, data, params) => {
    const answer = answers[`${method} ${url}`]
    if (answer === undefined) throw backendError(401, 'Please log in.')
    return typeof answer === 'function' ? answer(data, params) : answer
  })
}

// An error shaped like the ones apiCall throws.
export function backendError(status, message, fields = {}) {
  const error = new Error(message)
  error.status = status
  error.fields = fields
  return error
}

// Renders the whole app (with AuthProvider and every route) at a URL.
export function renderApp(url) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  )
}
