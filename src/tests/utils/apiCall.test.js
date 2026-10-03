import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import axios from 'axios'

// Replace axios with a fake so no real request is sent.
// vi.hoisted makes `request` exist before the vi.mock factory runs.
const { request } = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('axios', () => ({ default: { create: vi.fn(() => ({ request })) } }))

const { default: apiCall } = await import('../../utils/apiCall')
// apiCall.js calls axios.create once, when it is first imported. Save that call now,
// because Vitest clears the call history of mocks between tests.
const createOptions = axios.create.mock.calls[0][0]

describe('apiCall', () => {
  beforeEach(() => {
    request.mockReset()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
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

  // MOCK: delete these two tests together with utils/mock/
  it('answers from the mock routes when mocks are on and a mock exists', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true')

    const result = await apiCall('get', '/categories')

    expect(result.items.length).toBe(7)
    expect(request).not.toHaveBeenCalled()
  })

  it('calls the real API when mocks are on but this endpoint has no mock', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true')
    request.mockResolvedValue({ status: 200, data: { ok: true } })

    const result = await apiCall('get', '/endpoint-without-a-mock')

    expect(result).toEqual({ ok: true })
    expect(request).toHaveBeenCalledTimes(1)
  })
})
