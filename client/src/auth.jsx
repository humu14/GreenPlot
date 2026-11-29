import { createContext, useContext, useState } from 'react'
import api from './api'

const AuthContext = createContext(null)
const KEY = 'gp_user'

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null
  } catch {
    return null
  }
}

// No tokens: the logged-in user (returned by register/login) is kept in localStorage
// and its _id is sent as owner / borrower in API calls.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser)

  const saveSession = ({ user }) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(user))
    } catch {
      /* storage unavailable: session lasts until reload */
    }
    setUser(user)
  }

  const login = async (email, password) => saveSession((await api.post('/auth/login', { email, password })).data)
  const register = async (data) => saveSession((await api.post('/auth/register', data)).data)
  const logout = () => {
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, loading: false, login, register, logout }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
