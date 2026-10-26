import { afterEach, describe, expect, it, vi } from 'vitest'
import { serverEmit } from '../../utils/mock/fakeSocket'

// setupTests.js replaces utils/socket.js everywhere; this file checks the real one.
const { connectSocket, disconnectSocket, onSocket } = await vi.importActual('../../utils/socket')

afterEach(() => {
  disconnectSocket()
  vi.unstubAllEnvs()
})

describe('socket', () => {
  it('passes events to the listeners, also to ones added before the connection opened', () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true') // the fake socket stands in for the backend
    const early = vi.fn()
    const stop = onSocket('message:new', early)
    connectSocket()
    serverEmit('message:new', { conversationId: 'c1' })
    expect(early).toHaveBeenCalledWith({ conversationId: 'c1' })

    stop()
    serverEmit('message:new', { conversationId: 'c2' })
    expect(early).toHaveBeenCalledTimes(1)
  })

  it('stops passing events after logout (disconnect)', () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true')
    const handler = vi.fn()
    const stop = onSocket('message:new', handler)
    connectSocket()
    disconnectSocket()
    serverEmit('message:new', {})
    expect(handler).not.toHaveBeenCalled()
    stop()
  })
})
