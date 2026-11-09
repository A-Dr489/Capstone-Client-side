import { afterEach, describe, expect, it, vi } from 'vitest'
import { io } from 'socket.io-client'

// A fake socket.io-client connection: the test plays the backend through `server`.
const server = vi.hoisted(() => ({ handlers: {}, any: null }))
vi.mock('socket.io-client', () => ({
  io: vi.fn(() => {
    server.handlers = {}
    server.any = null
    const fake = {
      onAny: (handler) => { server.any = handler },
      on: (event, handler) => { server.handlers[event] = handler },
      connect: vi.fn(),
      disconnect: vi.fn(() => { server.any = null }),
    }
    server.socket = fake
    return fake
  }),
}))

// setupTests.js replaces utils/socket.js everywhere; this file checks the real one.
const { connectSocket, disconnectSocket, onSocket } = await vi.importActual('../../utils/socket')
const emit = (event, data) => server.any && server.any(event, data)

afterEach(() => {
  disconnectSocket()
  vi.restoreAllMocks()
})

describe('socket', () => {
  it('connects with the login cookie and passes events to the listeners, also to early ones', () => {
    const early = vi.fn()
    const stop = onSocket('message:new', early)
    connectSocket()
    expect(io).toHaveBeenLastCalledWith({ withCredentials: true })
    emit('message:new', { conversationId: 'c1' })
    expect(early).toHaveBeenCalledWith({ conversationId: 'c1' })

    stop()
    emit('message:new', { conversationId: 'c2' })
    expect(early).toHaveBeenCalledTimes(1)
  })

  it('stops passing events after logout (disconnect)', () => {
    const handler = vi.fn()
    const stop = onSocket('message:new', handler)
    connectSocket()
    const fake = server.socket
    disconnectSocket()
    expect(fake.disconnect).toHaveBeenCalled()
    emit('message:new', {})
    expect(handler).not.toHaveBeenCalled()
    stop()
  })

  it('ends the session only on "Please log in"; other connection errors just retry', () => {
    const ended = vi.fn()
    window.addEventListener('roombnb:session-ended', ended)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    connectSocket()
    server.handlers.connect_error(new Error('xhr poll error'))
    server.handlers.connect_error(new Error('Origin not allowed'))
    expect(ended).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledTimes(1)
    server.handlers.connect_error(new Error('Please log in'))
    expect(ended).toHaveBeenCalledTimes(1)
    window.removeEventListener('roombnb:session-ended', ended)
  })

  it('connects again when the server cuts the connection, but not after its own logout', () => {
    connectSocket()
    server.handlers.disconnect('io server disconnect')
    expect(server.socket.connect).toHaveBeenCalledTimes(1)
    server.handlers.disconnect('transport close') // socket.io-client retries this one itself
    expect(server.socket.connect).toHaveBeenCalledTimes(1)
  })
})
