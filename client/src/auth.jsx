import { createContext, useContext, useEffect, useState } from 'react'
import api from './api'

const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const request = new AbortController()
    api.get('/auth/session', { signal: request.signal })
      .then(({ data }) => { if (!request.signal.aborted) setUser(data.user) })
      .catch(() => {})
      .finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [])

  const login = async (email, password) => setUser((await api.post('/auth/login', { email, password })).data.user)
  const register = async (data) => setUser((await api.post('/auth/register', data)).data.user)
  const logout = async () => {
    await api.post('/auth/logout')
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, loading, login, register, logout, setUser }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)

// An administrator may have approved an application in another session.
// eslint-disable-next-line react-refresh/only-export-components
export function useGardenAccess() {
  const { user, setUser } = useAuth()
  useEffect(() => {
    if (user.role === 'admin') return
    const request = new AbortController()
    const refresh = () => api.get('/auth/session', { signal: request.signal })
      .then(({ data }) => {
        if (!request.signal.aborted) setUser(current => current?._id === data.user._id ? data.user : current)
      })
      .catch(() => {})
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      request.abort()
      window.removeEventListener('focus', refresh)
    }
  }, [user._id, user.role, setUser])
  return user
}
