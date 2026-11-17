import { createContext, useCallback, useEffect, useState } from 'react'
import apiCall from '../utils/apiCall'
import { connectSocket, disconnectSocket } from '../utils/socket'

// Who is logged in, available to every page:
//   const { user, setUser, loading, logout, standing, reloadStanding } = useContext(AuthContext)
// `user` is null when logged out. `loading` is true until the first /auth/me answer arrives.
// The login token itself is an httpOnly cookie, so it never appears here.
// (The lint rule below only affects hot reload: editing this file reloads the whole page in dev.
// Keeping the context and its provider in one file is simpler than splitting them.)
// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // Ask the backend once, when the app starts, whether the cookie belongs to someone.
  useEffect(() => {
    apiCall('get', '/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setUser(null)) // 401 = not logged in
      .finally(() => setLoading(false))

    // apiCall sends this event when any request answers 401: the session expired or was ended
    // elsewhere (e.g. a password reset). Forget the user, so the app shows the login page.
    const forgetUser = () => setUser(null)
    window.addEventListener('roombnb:session-ended', forgetUser)
    return () => window.removeEventListener('roombnb:session-ended', forgetUser)
  }, [])

  // The live connection (chat, and notifications in 3.D) is open while someone is logged in.
  const userId = user ? user.id : null
  useEffect(() => {
    if (!userId) return
    connectSocket()
    return () => disconnectSocket()
  }, [userId])

  // Phase 4.C: the strike system. `standing` = { strikes, blocked, bookingBlockedUntil } of the
  // logged-in user (null until loaded, or when logged out). While `blocked`, they can't book or take
  // bookings (4 strikes, or a suspension by the admin). reloadStanding() after a late cancellation.
  const [standingState, setStandingState] = useState({ userId: null, standing: null })
  const reloadStanding = useCallback(() => {
    if (!userId) return
    apiCall('get', '/users/me/standing')
      .then((data) => setStandingState({ userId, standing: data }))
      .catch(() => {}) // without it the app works as if there were no strikes; the backend still refuses
  }, [userId])
  useEffect(() => reloadStanding(), [reloadStanding])
  const standing = standingState.userId === userId ? standingState.standing : null

  async function logout() {
    try {
      await apiCall('post', '/auth/logout')
    } finally {
      setUser(null) // log out on this screen even if the request failed
    }
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, logout, standing, reloadStanding }}>{children}</AuthContext.Provider>
  )
}
