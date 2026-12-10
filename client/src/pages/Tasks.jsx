import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { errMsg } from '../api.js'
import { useAuth } from '../auth.jsx'
import { calendarDate, gardenDateTime, gardenDateTimeInput } from '../dates.js'
import Modal from '../components/Modal.jsx'
import { useResource } from '../useResource.js'

const messages = {
  synced: 'Google Calendar is up to date.',
  disconnected: 'Connect Google Calendar to add your reminders and workshop registrations.',
  unconfigured: 'Google Calendar is unavailable until the server is configured.',
  retry: 'Your changes are saved. Google Calendar could not sync. Try again below.',
  failed: 'Google Calendar authorization did not complete. Connect again to retry.',
}

function TaskForm({ bookings, onSaved, onClose }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function create(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const { data: saved } = await api.post('/tasks', {
        ...data, repeatDays: Number(data.repeatDays), reminderMinutes: Number(data.reminderMinutes),
      })
      onSaved(saved.calendar)
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Add a recurring plot task" onClose={onClose}>
      {error && <p className="alert" role="alert">{error}</p>}
      <form onSubmit={create} className="form-grid">
        <label className="span-2">Plot booking
          <select name="booking" required>{bookings.map((plot) => <option key={plot._id} value={plot._id}>
            {plot.garden} · Plot {plot.plotNumber} · ends {calendarDate(plot.endsOn)}
          </option>)}</select>
        </label>
        <label className="span-2">Task name<input required name="title" maxLength={120} placeholder="Water the tomato beds" /></label>
        <label className="span-2">First date and time (Dhaka)
          <input required name="startsAt" type="datetime-local" defaultValue={gardenDateTimeInput(new Date(Date.now() + 3600000))} />
        </label>
        <label>Repeat every (days)<input required name="repeatDays" type="number" min="1" max="90" defaultValue="1" /></label>
        <label>Remind me before (minutes)
          <input required name="reminderMinutes" type="number" min="0" max="1440" defaultValue="15" />
        </label>
        <div className="actions span-2"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Add task'}</button></div>
      </form>
    </Modal>
  )
}

export default function Tasks() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [composing, setComposing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(messages[params.get('calendar')] ?? '')
  const [busy, setBusy] = useState(false)
  const calendar = useResource('/google-calendar')
  const tasks = useResource('/tasks')
  const canManage = ['coordinator', 'admin'].includes(user.role)
  const flags = useResource(canManage ? '/tasks/flags' : null)
  const list = tasks.data?.tasks.filter((task) => task.status !== 'cancelled') ?? []

  async function change(action, success) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { data } = await action()
      setNotice(messages[data?.calendar] ?? success)
      tasks.reload()
      flags.reload()
      calendar.reload()
      if (params.has('calendar')) setParams({}, { replace: true })
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  const loadError = tasks.error || calendar.error || flags.error
  return (
    <div className="page">
      <header className="page-head">
        <h1>Plot tasks</h1>
        <button className="btn" onClick={() => setComposing(true)} disabled={!tasks.data?.bookings.length}>Add a task</button>
      </header>
      {(loadError || error) && <p className="alert" role="alert">{loadError || error}</p>}
      {notice && <p className="alert ok" role="status">{notice}</p>}
      <section id="google-calendar" className="card pad registry-row">
        <div><h2>Google Calendar</h2><p className="muted">
          {calendar.data?.connected ? 'Connected for plot reminders and confirmed workshop registrations.'
            : calendar.data?.configured ? 'Add plot reminders and confirmed workshop registrations to your calendar.'
              : calendar.data ? 'Calendar sync is unavailable until the server is configured.' : 'Checking calendar connection…'}
        </p></div>
        {calendar.data?.configured && <div className="actions">
          <a className="btn ghost" href="/api/google-calendar/connect">{calendar.data.connected ? 'Reconnect' : 'Connect Google Calendar'}</a>
          {calendar.data.connected && <>
            <button className="btn" disabled={busy} onClick={() => change(() => api.post('/google-calendar/sync'))}>Sync now</button>
            <button className="btn ghost" disabled={busy} onClick={() => change(() => api.delete('/google-calendar'), 'Calendar disconnected.')}>Disconnect</button>
          </>}
        </div>}
      </section>
      <section className="list module-form">
        <h2>My plot reminders</h2>
        {tasks.data && !tasks.data.bookings.length && <p className="muted">An active <Link to="/plot-bookings">plot booking</Link> is required to add a task.</p>}
        {tasks.data && list.length === 0 && <div className="card empty">No plot tasks yet.</div>}
        {!tasks.data && !tasks.error && <p className="muted">Loading plot tasks…</p>}
        {list.map((task) => <article className="card req" key={task._id}>
          <div className="req-main">
            <h3>{task.title}</h3>
            <p className="muted">{task.gardenName} · Plot {task.plotNumber} · every {task.repeatDays} {task.repeatDays === 1 ? 'day' : 'days'}</p>
            {task.status !== 'ended' && <p>{task.status === 'due' ? 'Due since' : 'Next due'} {gardenDateTime(task.nextDueAt)} (Dhaka)</p>}
            {task.lastCompletedAt && <small>Last completed {gardenDateTime(task.lastCompletedAt)} (Dhaka)</small>}
          </div>
          <div className="req-side">
            <span className={`badge ${task.flagged ? 'failed' : task.status === 'due' ? 'pending' : ''}`}>{task.flagged ? 'Flagged to coordinator' : task.status}</span>
            <div className="actions">
              {task.status === 'due' && <button className="btn sm" disabled={busy} onClick={() => change(() => api.put(`/tasks/${task._id}/complete`), 'Task marked done.')}>Mark done</button>}
              {task.status !== 'ended' && <button className="btn ghost sm" disabled={busy} onClick={() => {
                if (window.confirm('Cancel this recurring task?')) change(() => api.delete(`/tasks/${task._id}`), 'Task cancelled.')
              }}>Cancel task</button>}
            </div>
          </div>
        </article>)}
      </section>
      {canManage && <section className="list module-form">
        <h2>Missed tasks on managed plots</h2>
        {flags.data?.length === 0 && <p className="muted">No managed plots have tasks overdue by three days.</p>}
        {flags.data?.map((task) => <article className="card req" key={task._id}>
          <div><h3>{task.title}</h3><p>{task.gardenName} · Plot {task.plotNumber} · {task.gardener?.name ?? 'Former member'}</p></div>
          <p className="muted">Due since {gardenDateTime(task.nextDueAt)} (Dhaka)</p>
        </article>)}
      </section>}
      {composing && <TaskForm bookings={tasks.data?.bookings ?? []} onClose={() => setComposing(false)} onSaved={(status) => {
        setComposing(false)
        setNotice(messages[status] ?? 'Task added.')
        tasks.reload()
      }} />}
    </div>
  )
}
