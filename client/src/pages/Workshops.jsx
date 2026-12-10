import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { errMsg } from '../api.js'
import { useAuth } from '../auth.jsx'
import { gardenDateTime } from '../dates.js'
import Modal from '../components/Modal.jsx'
import { useResource } from '../useResource.js'

function EventForm({ gardens, gardenId, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function create(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      await api.post('/workshops', { ...data, capacity: Number(data.capacity) })
      onSaved()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Host an event" onClose={onClose}>
      {error && <p className="alert" role="alert">{error}</p>}
      <form className="form-grid" onSubmit={create}>
        <label className="span-2">Garden
          <select name="garden" required defaultValue={gardens.some((garden) => garden._id === gardenId) ? gardenId : gardens[0]._id}>
            {gardens.map((garden) => <option key={garden._id} value={garden._id}>{garden.name}</option>)}
          </select>
        </label>
        <label className="span-2">Title<input required name="title" maxLength={120} /></label>
        <label className="span-2">Description<textarea required name="description" maxLength={3000} rows={4} /></label>
        <label>Starts (Dhaka)<input required type="datetime-local" name="startsAt" /></label>
        <label>Ends (Dhaka)<input required type="datetime-local" name="endsAt" /></label>
        <label>Location<input required name="location" maxLength={250} /></label>
        <label>Seats<input required type="number" name="capacity" min="1" max="500" defaultValue="12" /></label>
        <div className="actions span-2"><button className="btn" disabled={busy}>{busy ? 'Publishing…' : 'Publish event'}</button></div>
      </form>
    </Modal>
  )
}

function EventRoster({ workshop, onClose }) {
  const path = `/workshops/${workshop._id}/roster`
  const roster = useResource(path)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ended = new Date(workshop.endsAt) <= new Date()

  async function mark(id, attendance) {
    setBusy(true)
    setError('')
    try {
      await api.put(`${path}/${id}`, { attendance })
      roster.reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={workshop.title + ' roster'} onClose={onClose}>
      {(roster.error || error) && <p className="alert" role="alert">{roster.error || error}</p>}
      {!roster.data && !roster.error && <p className="muted">Loading roster…</p>}
      {roster.data?.length === 0 && <p className="muted">No registrations yet.</p>}
      <div className="list">{roster.data?.map((member) => <div className="registry-row" key={member._id}>
        <div><strong>{member.name}</strong><p className="muted">{member.status}</p></div>
        {ended && member.status === 'confirmed' && <label>
          <span className="label-text">Attendance for {member.name}</span>
          <select disabled={busy} value={member.attendance || ''} onChange={(event) => mark(member._id, event.target.value)}>
            <option disabled value="">Unmarked</option><option value="present">Present</option><option value="absent">Absent</option>
          </select>
        </label>}
      </div>)}</div>
    </Modal>
  )
}

const calendarNotices = {
  synced: 'Google Calendar is up to date.',
  disconnected: 'Connect Google Calendar from Plot Tasks to sync this event.',
  unconfigured: 'Google Calendar is unavailable until the server is configured.',
  retry: 'Calendar sync did not finish. Retry from Plot Tasks.',
}

export default function Workshops() {
  const [query] = useSearchParams()
  const gardenId = query.get('garden')
  const { user } = useAuth()
  const managed = useResource(['coordinator', 'admin'].includes(user.role) ? '/gardens?manage=true' : null)
  const gardens = managed.data?.filter((garden) => garden.status === 'approved') ?? []
  const [past, setPast] = useState(false)
  const [mine, setMine] = useState(false)
  const filters = new URLSearchParams({ past, mine })
  if (gardenId) filters.set('garden', gardenId)
  const list = useResource(`/workshops?${filters}`)
  const [composing, setComposing] = useState(false)
  const [roster, setRoster] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function register(workshop) {
    setBusy(true)
    setNotice('')
    setError('')
    const route = `/workshops/${workshop._id}/registration`
    try {
      const cancel = Boolean(workshop.registration)
      const { data } = cancel ? await api.delete(route) : await api.put(route)
      if (cancel) setNotice('Registration cancelled.')
      else if (data.status === 'waitlisted') setNotice('You joined the waitlist. The first available seat goes to the next person in line.')
      else setNotice(`Your seat is confirmed. ${calendarNotices[data.calendar] ?? ''}`.trim())
      list.reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      {gardenId && <Link className="back" to={`/gardens/${gardenId}`}>← Garden</Link>}
      <header className="page-head">
        <h1>Workshops &amp; events</h1>
        <div className="actions">
          <Link className="btn ghost" to="/tasks#google-calendar">Google Calendar</Link>
          {gardens.length > 0 && <button className="btn" onClick={() => setComposing(true)}>Host an event</button>}
        </div>
      </header>
      <div className="toolbar">
        <div className="seg">
          <button className={!past ? 'on' : ''} aria-pressed={!past} onClick={() => setPast(false)}>Upcoming</button>
          <button className={past ? 'on' : ''} aria-pressed={past} onClick={() => setPast(true)}>Past</button>
        </div>
        <label className="check"><input type="checkbox" checked={mine} onChange={(event) => setMine(event.target.checked)} /> My registrations</label>
      </div>
      {(list.error || managed.error || error) && <p className="alert" role="alert">{list.error || managed.error || error}</p>}
      {notice && <p className="alert ok" role="status">{notice}</p>}
      {!list.data && !list.error && <p className="muted">Loading events…</p>}
      {list.data?.length === 0 && <div className="card empty">No {past ? 'past' : 'upcoming'} events found.</div>}
      <div className="list">{list.data?.map((workshop) => {
        const registrationOpen = new Date(workshop.startsAt) > new Date()
        return <article className="card req" key={workshop._id}>
          <div className="req-main">
            <h2>{workshop.title}</h2>
            <p><Link to={`/gardens/${workshop.garden._id}`}>{workshop.garden.name}</Link> · {workshop.location}</p>
            <p className="muted">{gardenDateTime(workshop.startsAt)} – {gardenDateTime(workshop.endsAt)} (Dhaka)</p>
            <p className="prewrap">{workshop.description}</p>
          </div>
          <div className="req-side">
            {registrationOpen && <p>{workshop.seatsLeft} of {workshop.capacity} seats open{workshop.waitlisted ? ` · ${workshop.waitlisted} waiting` : ''}</p>}
            {workshop.registration && <span className={`badge ${workshop.registration === 'confirmed' ? 'approved' : 'pending'}`}>{workshop.registration}</span>}
            {workshop.attendance && <span className="chip">{workshop.attendance}</span>}
            <div className="actions">
              {workshop.canManage && <button className="btn ghost sm" onClick={() => setRoster(workshop)}>View roster</button>}
              {registrationOpen && (workshop.registration || workshop.canRegister) && <button className="btn sm" disabled={busy} onClick={() => register(workshop)}>
                {workshop.registration ? 'Cancel registration' : workshop.seatsLeft ? 'Register' : 'Join waitlist'}
              </button>}
              {registrationOpen && !workshop.canRegister && !workshop.registration && <Link className="btn ghost sm" to={`/gardens/${workshop.garden._id}`}>Join garden to register</Link>}
            </div>
          </div>
        </article>
      })}</div>
      {composing && <EventForm gardens={gardens} gardenId={gardenId} onClose={() => setComposing(false)} onSaved={() => {
        setComposing(false)
        setPast(false)
        setMine(false)
        setNotice('Event published.')
        list.reload()
      }} />}
      {roster && <EventRoster workshop={roster} onClose={() => setRoster(null)} />}
    </div>
  )
}
