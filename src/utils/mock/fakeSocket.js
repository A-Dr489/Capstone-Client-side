// TEMPORARY stand-in for the backend's Socket.IO connection, used when VITE_USE_MOCKS=true
// (utils/socket.js). The mock routes call `serverEmit(event, data)` where the real backend
// would emit to the logged-in person; it reaches the pages while the fake socket is connected.
let forward = null // the onAny handler of the open connection

export const fakeSocket = {
  onAny(handler) {
    forward = handler
  },
  disconnect() {
    forward = null
  },
}

// What the backend would do: send `event` to this browser.
export function serverEmit(event, data) {
  if (forward) forward(event, structuredClone(data))
}
