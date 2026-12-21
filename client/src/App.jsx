import { lazy, Suspense } from 'react'
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import Profile from './pages/Profile.jsx'
import Journals from './pages/Journals.jsx'
import JournalDetail from './pages/JournalDetail.jsx'
import SeedLibrary from './pages/SeedLibrary.jsx'
import SeedDetail from './pages/SeedDetail.jsx'
import SeedRequests from './pages/SeedRequests.jsx'
import PlantIdentification, { GardenIdentifications } from './pages/PlantIdentification.jsx'

const CoordinatorApplications = lazy(() => import('./pages/CoordinatorApplications.jsx'))
const Gardens = lazy(() => import('./pages/Gardens.jsx'))
const GardenDetail = lazy(() => import('./pages/Gardens.jsx').then(({ GardenDetail }) => ({ default: GardenDetail })))
const PlotBookings = lazy(() => import('./pages/PlotBookings.jsx'))
const PlantingCalendar = lazy(() => import('./pages/PlantingCalendar.jsx'))
const Harvests = lazy(() => import('./pages/Harvests.jsx'))
const CommunityQuestions = lazy(() => import('./pages/CommunityQuestions.jsx'))
const Tasks = lazy(() => import('./pages/Tasks.jsx'))
const HarvestSwaps = lazy(() => import('./pages/HarvestSwaps.jsx'))
const WeatherAlerts = lazy(() => import('./pages/WeatherAlerts.jsx'))
const Workshops = lazy(() => import('./pages/Workshops.jsx'))
const QuestionDetail = lazy(() => import('./pages/CommunityQuestions.jsx').then(({ QuestionDetail }) => ({ default: QuestionDetail })))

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
            <NavLink to="/gardens">Gardens</NavLink>
            <NavLink to="/identify">Plant Identification</NavLink>
            <NavLink to="/journals">Crop Journal</NavLink>
            <NavLink to="/seeds" end>Seed Library</NavLink>
            <NavLink to="/seeds/requests">Seed Requests</NavLink>
            <NavLink to="/plot-bookings">Plot Booking</NavLink>
            <NavLink to="/planting-calendar">Planting Calendar</NavLink>
            <NavLink to="/harvests">Harvest Log</NavLink>
            <NavLink to="/questions">Community Q&amp;A</NavLink>
            <NavLink to="/tasks">Plot Tasks</NavLink>
            <NavLink to="/harvest-swaps">Harvest Swaps</NavLink>
            <NavLink to="/weather-alerts">Weather Alerts</NavLink>
            <NavLink to="/workshops">Workshops &amp; Events</NavLink>
          </nav>
        )}
        <div className="spacer" />
        {user ? (
          <div className="who">
            <NavLink className="profile-link" to="/profile">
              <span className="avatar" aria-hidden="true">{user.name[0]?.toUpperCase()}</span>
              <span className="who-name">{user.name}</span>
              <span className="small">My profile</span>
            </NavLink>
            <button
              className="btn ghost sm"
              onClick={async () => {
                try {
                  await logout()
                  nav('/login')
                } catch {
                  alert('Could not log out. Try again.')
                }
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
        <Suspense fallback={<div className="page muted">Loading…</div>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/profile" element={<Private><Profile /></Private>} />
            <Route path="/" element={<Navigate to="/journals" replace />} />
            <Route path="/journals" element={<Private><Journals /></Private>} />
            <Route path="/journals/:id" element={<Private><JournalDetail /></Private>} />
            <Route path="/seeds" element={<Private><SeedLibrary /></Private>} />
            <Route path="/seeds/requests" element={<Private><SeedRequests /></Private>} />
            <Route path="/seeds/:id" element={<Private><SeedDetail /></Private>} />
            <Route path="/gardens" element={<Private><Gardens /></Private>} />
            <Route path="/gardens/:id" element={<Private><GardenDetail /></Private>} />
            <Route path="/gardens/:id/identifications" element={<Private><GardenIdentifications /></Private>} />
            <Route path="/coordinators" element={<Private><CoordinatorApplications /></Private>} />
            <Route path="/plot-bookings" element={<Private><PlotBookings /></Private>} />
            <Route path="/planting-calendar" element={<Private><PlantingCalendar /></Private>} />
            <Route path="/harvests" element={<Private><Harvests /></Private>} />
            <Route path="/questions" element={<Private><CommunityQuestions /></Private>} />
            <Route path="/questions/:id" element={<Private><QuestionDetail /></Private>} />
            <Route path="/tasks" element={<Private><Tasks /></Private>} />
            <Route path="/harvest-swaps" element={<Private><HarvestSwaps /></Private>} />
            <Route path="/weather-alerts" element={<Private><WeatherAlerts /></Private>} />
            <Route path="/workshops" element={<Private><Workshops /></Private>} />
            <Route path="/identify" element={<Private><PlantIdentification /></Private>} />
            <Route path="*" element={<div className="page"><h1>Page not found</h1></div>} />
          </Routes>
        </Suspense>
      </main>
    </>
  )
}
