import { io } from 'socket.io-client'
import { SESSION_ENDED } from './apiCall'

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
  // In development the dev server passes /socket.io on to the backend (vite.config.js).
  // On a host with another domain than the API, connect to the API's own address.
  const apiUrl = import.meta.env.VITE_API_URL
  socket = apiUrl ? io(new URL(apiUrl).origin, { withCredentials: true }) : io({ withCredentials: true })
  socket.onAny((event, data) => {
    for (const handler of listeners[event] || []) handler(data)
  })

  // What the backend asks for (BACKEND_RESPONSE_SPRINT3.md, section 6):
  //   'Please log in'      the session is gone: log out here too (AuthContext listens)
  //   'Origin not allowed' a set-up mistake (this site's address isn't allowed by the backend)
  //   anything else        a network hiccup: socket.io-client keeps retrying by itself
  socket.on('connect_error', (err) => {
    if (err.message === 'Please log in') window.dispatchEvent(new Event(SESSION_ENDED))
    else if (err.message === 'Origin not allowed') console.error('The backend refused the live connection: Origin not allowed')
  })
  // The backend cuts the connection on logout or a password reset elsewhere, and socket.io-client
  // doesn't retry that by itself. Connect again: if the session is gone, 'Please log in' follows.
  socket.on('disconnect', (reason) => {
    if (reason === 'io server disconnect' && socket) socket.connect()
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
