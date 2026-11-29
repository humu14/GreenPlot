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

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
