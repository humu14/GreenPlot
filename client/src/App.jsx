import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import Journals from './pages/Journals.jsx'
import JournalDetail from './pages/JournalDetail.jsx'
import SeedLibrary from './pages/SeedLibrary.jsx'
import SeedDetail from './pages/SeedDetail.jsx'
import SeedRequests from './pages/SeedRequests.jsx'

function Private({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="page muted">Loading…</div>
  return user ? children : <Navigate to="/login" replace />
}

function Nav() {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-mark">🌱</span> GreenPlot
        </NavLink>
        {user && (
          <nav className="links">
            <NavLink to="/journals">Crop Journal</NavLink>
            <NavLink to="/seeds" end>Seed Library</NavLink>
            <NavLink to="/seeds/requests">Seed Requests</NavLink>
          </nav>
        )}
        <div className="spacer" />
        {user ? (
          <div className="who">
            <span className="avatar">{user.name[0]?.toUpperCase()}</span>
            <span className="who-name">{user.name}</span>
            <button
              className="btn ghost sm"
              onClick={() => {
                logout()
                nav('/login')
              }}
            >
              Log out
            </button>
          </div>
        ) : (
          <nav className="links">
            <NavLink to="/login">Log in</NavLink>
            <NavLink to="/register">Sign up</NavLink>
          </nav>
        )}
      </div>
    </header>
  )
}

export default function App() {
  return (
    <>
      <Nav />
      <main>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/" element={<Navigate to="/journals" replace />} />
          <Route path="/journals" element={<Private><Journals /></Private>} />
          <Route path="/journals/:id" element={<Private><JournalDetail /></Private>} />
          <Route path="/seeds" element={<Private><SeedLibrary /></Private>} />
          <Route path="/seeds/requests" element={<Private><SeedRequests /></Private>} />
          <Route path="/seeds/:id" element={<Private><SeedDetail /></Private>} />
          <Route path="*" element={<div className="page"><h1>Page not found</h1></div>} />
        </Routes>
      </main>
    </>
  )
}
