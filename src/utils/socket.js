import { io } from 'socket.io-client'
import { fakeSocket } from './mock/fakeSocket' // MOCK: delete when the backend's Socket.IO is live

// The one live connection to the backend (Socket.IO), opened after login and closed on logout
// by AuthContext. The backend knows who it is from the login cookie and sends events such as
// 'message:new' to that person only (PLAN.md, Phase 3.C).
//   useEffect(() => onSocket('message:new', (data) => …), [])   // onSocket returns the clean-up
// Listeners are kept here, not on the connection, so a page may listen before the connection
// opens (React runs a page's effects before AuthContext's) and keeps listening after a reconnect.
let socket = null
const listeners = {} // event -> [handler]

// The window event the messages page sends after marking a conversation read, so the navbar's
// unread badge counts again. (Not a socket event: it stays inside this browser tab.)
export const MESSAGES_READ = 'roombnb:messages-read'
// The same for notifications: sent after one or all are marked read, so the bell counts again.
export const NOTIFICATIONS_READ = 'roombnb:notifications-read'

export function connectSocket() {
  if (socket) return
  // MOCK: with VITE_USE_MOCKS=true the backend has no socket yet, so the fake one answers.
  if (import.meta.env.VITE_USE_MOCKS === 'true') {
    socket = fakeSocket
  } else {
    // In development the dev server passes /socket.io on to the backend (vite.config.js).
    // On a host with another domain than the API, connect to the API's own address.
    const apiUrl = import.meta.env.VITE_API_URL
    socket = apiUrl ? io(new URL(apiUrl).origin, { withCredentials: true }) : io({ withCredentials: true })
  }
  socket.onAny((event, data) => {
    for (const handler of listeners[event] || []) handler(data)
  })
}

export function disconnectSocket() {
  if (socket) socket.disconnect()
  socket = null
}

// Calls `handler` for every `event` until the returned function is called.
export function onSocket(event, handler) {
  listeners[event] = [...(listeners[event] || []), handler]
  return () => {
    listeners[event] = listeners[event].filter((h) => h !== handler)
  }
}
