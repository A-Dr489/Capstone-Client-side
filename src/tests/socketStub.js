// The stand-in for utils/socket.js in tests (see setupTests.js): same exports, no network.
const listeners = {}

export const MESSAGES_READ = 'roombnb:messages-read'
export const NOTIFICATIONS_READ = 'roombnb:notifications-read'
export function connectSocket() {}
export function disconnectSocket() {}

export function onSocket(event, handler) {
  listeners[event] = [...(listeners[event] || []), handler]
  return () => {
    listeners[event] = listeners[event].filter((h) => h !== handler)
  }
}

// Sends `event` to every page listening, like the backend would.
export function emitSocket(event, data) {
  for (const handler of listeners[event] || []) handler(data)
}
