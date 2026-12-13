import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { errMsg } from '../api'
import { useAuth } from '../auth.jsx'
import { calendarDate, dateInput, gardenDateTime } from '../dates'
import { useResource } from '../useResource'

const actionLabels = {
  approve: 'Approve',
  decline: 'Decline',
  warn: 'Send inactivity warning',
  release: 'Release plot',
  tend: 'Record plot care',
  cancel: 'Cancel booking',
}

function BookingList({ managed, resource, act, busy }) {
  if (resource.error) return <p className="alert" role="alert">{resource.error}</p>
  if (!resource.data) return <p className="muted">Loading bookings…</p>
  if (!resource.data.length) return <p className="muted">No bookings yet.</p>

  const today = dateInput()
  return <div className="list">{resource.data.map((booking) => {
    const expired = dateInput(new Date(booking.endsOn)) < today
    const waiting = ['pending', 'waitlisted'].includes(booking.status)
    const { active, canWarn, canRelease } = booking
    const actions = []
    if (managed) {
      if (waiting && !expired) actions.push('approve')
      if (waiting) actions.push('decline')
      if (canWarn) actions.push('warn')
      if (canRelease) actions.push('release')
    } else {
      if (active) actions.push('tend')
      if (waiting || (booking.status === 'approved' && !expired)) actions.push('cancel')
    }

    return (
      <article className="card req" key={booking._id}>
        <div className="req-main">
          <strong>{booking.garden?.name ?? 'Garden'} · Plot {booking.plotNumber}</strong>
          <span>{calendarDate(booking.startsOn)} to {calendarDate(booking.endsOn)}</span>
          {managed && <span className="small muted">Requested by {booking.gardener?.name ?? 'Gardener'}</span>}
          {booking.lastTendedAt && <span className="small muted">Last tended {gardenDateTime(booking.lastTendedAt)}</span>}
          {active && booking.releaseAfter && (
            <p className="alert" role="status">Inactivity warning. The plot may be released from {gardenDateTime(booking.releaseAfter)}. Record plot care to clear the warning.</p>
          )}
        </div>
        <div className="req-side">
          <span className={`badge ${booking.status}`}>{expired && (waiting || booking.status === 'approved') ? 'Season ended' : booking.status}</span>
          <div className="actions">
            {actions.map((action) => (
              <button className={`btn sm ${action === 'approve' || action === 'tend' ? '' : 'ghost'}`} key={action}
                disabled={busy} onClick={() => act(booking, action)}>
                {actionLabels[action]}
              </button>
            ))}
          </div>
        </div>
      </article>
    )
  })}</div>
}

export default function PlotBookings() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [managed, setManaged] = useState(false)
  const [filters, setFilters] = useState(() => ({
    garden: params.get('garden') || '',
    startsOn: dateInput(),
    endsOn: dateInput(new Date(Date.now() + 90 * 86400000)),
    minSize: '',
    sunlight: '',
  }))
  const [onlyFree, setOnlyFree] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const canManage = ['coordinator', 'admin'].includes(user.role)
  const booking = useResource(managed ? '/plot-bookings?manage=true' : '/plot-bookings')
  const gardens = useResource('/gardens')
  const today = dateInput()
  const validPeriod = filters.startsOn >= today && filters.endsOn >= filters.startsOn
  const search = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
  const directory = useResource(!managed && validPeriod ? `/plot-bookings/plots?${search}` : null)
  const rows = directory.data?.filter((plot) => !onlyFree || plot.free)

  function setField(event) {
    const { name, value } = event.target
    setFilters((previous) => ({ ...previous, [name]: value }))
    setFeedback(null)
  }

  async function save(request, success) {
    setBusy(true)
    setFeedback(null)
    try {
      const { data, headers } = await request()
      const message = typeof success === 'function' ? success(data) : success
      setFeedback({ text: headers['x-calendar-sync'] === 'retry' ? message + ' Calendar sync failed. Retry from Plot Tasks.' : message })
      directory.reload()
      booking.reload()
    } catch (error) {
      setFeedback({ error: true, text: errMsg(error) })
    } finally {
      setBusy(false)
    }
  }

  const request = (plot) => save(() => api.post('/plot-bookings', {
    garden: plot.garden._id, plotNumber: plot.number, startsOn: filters.startsOn, endsOn: filters.endsOn,
  }), (record) => record.status === 'waitlisted' ? 'You joined the waitlist.' : 'Your request was sent to the coordinator.')

  const act = (record, action) => {
    if (action === 'release' && !confirm(`Release plot ${record.plotNumber} and make it available to the waitlist?`)) return
    if (action === 'cancel' && !confirm(`Cancel your booking or request for plot ${record.plotNumber}?`)) return
    save(() => api.patch(`/plot-bookings/${record._id}/${action}`), 'Booking updated.')
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Plot Booking</h1>
        {canManage && <div className="seg">
          <button type="button" className={managed ? '' : 'on'} aria-pressed={!managed}
            onClick={() => { setManaged(false); setFeedback(null) }}>Find and book plots</button>
          <button type="button" className={managed ? 'on' : ''} aria-pressed={managed}
            onClick={() => { setManaged(true); setFeedback(null) }}>Manage bookings</button>
        </div>}
      </div>
      {feedback && <p className={feedback.error ? 'alert' : 'alert ok'} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
      {!managed && <>
        <div className="toolbar date-toolbar">
          <label>Garden
            <select name="garden" value={filters.garden} onChange={setField}>
              <option value="">All gardens</option>
              {gardens.data?.map((garden) => <option key={garden._id} value={garden._id}>{garden.name}</option>)}
            </select>
          </label>
          <label>Season starts<input type="date" name="startsOn" min={today} value={filters.startsOn} onChange={setField} /></label>
          <label>Season ends<input type="date" name="endsOn" min={filters.startsOn || today} value={filters.endsOn} onChange={setField} /></label>
          <label>Minimum size (m²)<input type="number" name="minSize" min="0" step="0.01" value={filters.minSize} onChange={setField} /></label>
          <label>Sunlight
            <select name="sunlight" value={filters.sunlight} onChange={setField}>
              <option value="">Any sunlight</option>
              {['full sun', 'partial shade', 'full shade'].map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={onlyFree} onChange={(event) => setOnlyFree(event.target.checked)} /> Free plots only</label>
        </div>
        {(gardens.error || directory.error) && <p className="alert" role="alert">{gardens.error || directory.error}</p>}
        {!validPeriod && <p className="muted">Choose a start date from today onward and an end date on or after the start.</p>}
        {validPeriod && !directory.error && !rows && <p className="muted">Checking availability…</p>}
        {validPeriod && rows?.length === 0 && <p className="muted">No plots match these filters.</p>}
        {validPeriod && rows?.length > 0 && <div className="table-wrap card">
          <table>
            <thead><tr><th>Garden</th><th>Plot</th><th>Size</th><th>Sunlight</th><th>Availability</th><th>Booking</th></tr></thead>
            <tbody>{rows.map((plot) => (
              <tr key={`${plot.garden._id}:${plot.number}`}>
                <td><Link to={`/gardens/${plot.garden._id}`}>{plot.garden.name}</Link></td>
                <td>{plot.number}</td><td>{plot.size} m²</td><td>{plot.sunlight}</td>
                <td><span className={`badge ${plot.free ? 'approved' : 'pending'}`}>{plot.free ? 'Free' : 'Waitlist'}</span></td>
                <td><button className="btn sm" type="button" disabled={busy} onClick={() => request(plot)}>
                  {plot.free ? 'Request plot' : 'Join waitlist'}
                </button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>}
      </>}
      <h2>{managed ? 'Requests, waitlist and allocations' : 'My plot bookings'}</h2>
      {managed && <p className="muted">Requests are listed in arrival order. After 21 days without plot care, send a warning and wait seven days before releasing the plot.</p>}
      <BookingList managed={managed} resource={booking} act={act} busy={busy} />
    </div>
  )
}
