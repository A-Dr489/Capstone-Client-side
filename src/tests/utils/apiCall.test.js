import { beforeEach, describe, expect, it, vi } from 'vitest'
import axios from 'axios'

// Replace axios with a fake so no real request is sent.
// vi.hoisted makes `request` exist before the vi.mock factory runs.
const { request } = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('axios', () => ({ default: { create: vi.fn(() => ({ request })) } }))
// The mock table is empty right now, so the mock tests below give it a fake route.
const { findMockRoute } = vi.hoisted(() => ({ findMockRoute: vi.fn(() => null) }))
vi.mock('../../utils/mock/mockRoutes', () => ({ findMockRoute }))

const { default: apiCall, SESSION_ENDED } = await import('../../utils/apiCall')
// apiCall.js calls axios.create once, when it is first imported. Save that call now,
// because Vitest clears the call history of mocks between tests.
const createOptions = axios.create.mock.calls[0][0]

describe('apiCall', () => {
  beforeEach(() => {
    request.mockReset()
  })

  it('creates one axios instance that sends the cookie and the CSRF header', () => {
    expect(createOptions).toMatchObject({
      withCredentials: true,
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    })
  })

  it('sends method, url, body and query, and returns only the response body', async () => {
    request.mockResolvedValue({ status: 200, data: { user: { id: 1 } } })

    const result = await apiCall('post', '/auth/login', { email: 'a@b.c' }, { page: 2 })

    expect(request).toHaveBeenCalledWith({ method: 'post', url: '/auth/login', data: { email: 'a@b.c' }, params: { page: 2 } })
    expect(result).toEqual({ user: { id: 1 } })
  })

  it('turns a backend error into an Error with the backend message, status and fields', async () => {
    request.mockRejectedValue({
      response: { status: 400, data: { error: 'Please fix the form.', fields: { email: 'Already used' } } },
    })

    await expect(apiCall('post', '/auth/register', {})).rejects.toMatchObject({
      message: 'Please fix the form.',
      status: 400,
      fields: { email: 'Already used' },
    })
  })

  it('uses a general message when the backend error has no body', async () => {
    request.mockRejectedValue({ response: { status: 500, data: '' } })

    await expect(apiCall('get', '/spaces/mine')).rejects.toMatchObject({
      message: 'Something went wrong. Please try again.',
      status: 500,
      fields: {},
    })
  })

  it('explains a network failure (no response at all)', async () => {
    request.mockRejectedValue(new Error('Network Error'))

    await expect(apiCall('get', '/spaces/mine')).rejects.toMatchObject({
      message: 'Cannot reach the server. Check your internet connection.',
      status: 0,
    })
  })

  it('explains a file the server refuses as too large (413 without a JSON body)', async () => {
    request.mockRejectedValue({ response: { status: 413, data: '<html>413</html>' } })
    await expect(apiCall('post', '/users/me/photo', new FormData())).rejects.toMatchObject({
      message: 'This file is too large to upload.',
      status: 413,
    })
  })

  it('announces that the session ended on a 401, except for the login and session calls', async () => {
    const listener = vi.fn()
    window.addEventListener(SESSION_ENDED, listener)
    request.mockRejectedValue({ response: { status: 401, data: { error: 'Please log in to continue' } } })

    await expect(apiCall('get', '/auth/me')).rejects.toMatchObject({ status: 401 }) // just "not logged in"
    await expect(apiCall('post', '/auth/login', {})).rejects.toMatchObject({ status: 401 }) // wrong password
    expect(listener).not.toHaveBeenCalled()

    await expect(apiCall('get', '/spaces/mine')).rejects.toMatchObject({ status: 401 })
    expect(listener).toHaveBeenCalledTimes(1)
    window.removeEventListener(SESSION_ENDED, listener)
  })

  it('turns fields._ (an error for no input) into the message, leaving the real fields', async () => {
    request.mockRejectedValue({
      response: { status: 400, data: { error: 'Please correct the highlighted fields', fields: { _: "You can't change an admin's account." } } },
    })
    await expect(apiCall('post', '/admin/users/u1/status', {})).rejects.toMatchObject({
      message: "You can't change an admin's account.", status: 400, fields: {},
    })
  })

  // MOCK: the next two tests go if src/utils/mock/ is ever deleted
  it('answers a mocked endpoint from the mock when VITE_USE_MOCKS=true, without a request', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true')
    findMockRoute.mockImplementation((method, url) => (url === '/fake' ? () => ({ fake: true }) : null))
    const result = await apiCall('get', '/fake')
    expect(result).toEqual({ fake: true })
    expect(request).not.toHaveBeenCalled()
    vi.unstubAllEnvs()
  })

  it('sends everything else to the backend, also with VITE_USE_MOCKS=true', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true')
    request.mockResolvedValue({ status: 200, data: { items: [] } })
    await apiCall('get', '/spaces/mine')
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: '/spaces/mine' }))
    vi.unstubAllEnvs()
  })
})
