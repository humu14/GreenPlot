import { useState } from 'react'
import api, { errMsg } from '../api'
import { useAuth } from '../auth.jsx'
import Modal from '../components/Modal.jsx'
import { calendarDate, dateInput, months } from '../dates'
import { useResource } from '../useResource'

const phases = [
  ['sowMonths', 'Sow'],
  ['transplantMonths', 'Transplant'],
  ['harvestMonths', 'Harvest'],
]

function ScheduleForm({ schedule, onSaved }) {
  const [form, setForm] = useState(() => schedule ? {
    ...schedule, transplantDays: schedule.transplantDays ?? '',
  } : {
    crop: '', season: '', sowMonths: [], transplantMonths: [], harvestMonths: [], transplantDays: '', harvestDays: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function setField(event) {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  function toggleMonth(field, month, checked) {
    setForm((previous) => ({
      ...previous,
      [field]: checked ? [...previous[field], month] : previous[field].filter((value) => value !== month),
    }))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const body = {
      ...form, harvestDays: Number(form.harvestDays),
      transplantDays: form.transplantDays === '' ? null : Number(form.transplantDays),
    }
    try {
      if (schedule) await api.patch(`/planting-calendar/${schedule._id}`, body)
      else await api.post('/planting-calendar', body)
      onSaved()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form-grid" onSubmit={submit}>
      {error && <p className="alert span-2" role="alert">{error}</p>}
      <label>Crop type<input required name="crop" maxLength={100} value={form.crop} onChange={setField} /></label>
      <label>Growing season<input required name="season" maxLength={100} value={form.season} onChange={setField} /></label>
      {phases.map(([field, title]) => <fieldset key={field} className="span-2 planting-months">
        <legend>{title} months{field === 'transplantMonths' ? ' (optional)' : ''}</legend>
        <div>{months.map((month, index) => (
          <label className="check" key={month}>
            <input type="checkbox" checked={form[field].includes(index + 1)}
              onChange={(event) => toggleMonth(field, index + 1, event.target.checked)} />{month}
          </label>
        ))}</div>
      </fieldset>)}
      <label>Days from sowing to transplant
        <input type="number" name="transplantDays" value={form.transplantDays} onChange={setField} min="1" max="729"
          required={form.transplantMonths.length > 0} />
      </label>
      <label>Days from sowing to harvest
        <input type="number" name="harvestDays" value={form.harvestDays} onChange={setField} min="1" max="730" required />
      </label>
      <div className="actions span-2"><button className="btn" disabled={busy}>Save schedule</button></div>
    </form>
  )
}

export default function PlantingCalendar() {
  const { user } = useAuth()
  const schedules = useResource('/planting-calendar')
  const [month, setMonth] = useState(() => Number(dateInput().slice(5, 7)))
  const [crop, setCrop] = useState('')
  const [mine, setMine] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selected, setSelected] = useState('')
  const [sowingDate, setSowingDate] = useState(dateInput)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const journals = useResource(mine ? '/journals?mine=true' : null)
  const myCrops = new Set(journals.data?.map((journal) => journal.cropType.trim().toLowerCase()))
  const options = [...new Set(schedules.data?.map(({ crop }) => crop))]
  const matching = schedules.data?.filter((plan) =>
    (!crop || crop === plan.crop) && (!mine || myCrops.has(plan.crop.toLowerCase())))
  const plannedSchedule = schedules.data?.find((plan) => plan._id === selected)

  async function estimate(event) {
    event.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      const { data } = await api.get(`/planting-calendar/${selected}/estimate`, { params: { sowingDate } })
      setResult({ data, selected, sowingDate })
    } catch (error) {
      setResult({ error: errMsg(error), selected, sowingDate })
    } finally {
      setBusy(false)
    }
  }

  async function remove(schedule) {
    if (!confirm(`Delete the ${schedule.crop} schedule for ${schedule.season}?`)) return
    setBusy(true)
    setError('')
    try {
      await api.delete(`/planting-calendar/${schedule._id}`)
      if (selected === schedule._id) setSelected('')
      setResult(null)
      if (crop === schedule.crop) setCrop('')
      schedules.reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  const visibleResult = plannedSchedule && result?.selected === selected && result.sowingDate === sowingDate ? result : null

  return (
    <div className="page">
      <div className="page-head">
        <h1>Seasonal Planting Calendar</h1>
        {user.role === 'admin' && <button className="btn" onClick={() => setEditing('new')}>Add crop schedule</button>}
      </div>
      {(schedules.error || journals.error || error) && <p className="alert" role="alert">{schedules.error || journals.error || error}</p>}
      {!schedules.data && !schedules.error && <p className="muted">Loading planting schedules…</p>}
      {schedules.data?.length === 0 && <p className="muted">No crop schedules have been added yet.</p>}
      {schedules.data?.length > 0 && <>
        <div className="toolbar date-toolbar">
          <label>Month<select value={month} onChange={(event) => setMonth(Number(event.target.value))}>
            {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
          </select></label>
          <label>Crop type<select value={crop} onChange={(event) => setCrop(event.target.value)}>
            <option value="">All crops</option>
            {options.map((name) => <option key={name}>{name}</option>)}
          </select></label>
          <label className="check"><input type="checkbox" checked={mine} onChange={(event) => setMine(event.target.checked)} /> My journal crops</label>
        </div>
        {mine && !journals.data && !journals.error ? <p className="muted">Loading your crops…</p> :
          <div className="grid">
            {phases.map(([field, title]) => {
              const tasks = matching.filter((plan) => plan[field].includes(month))
              return <section className="card pad" key={field}>
                <h2>{title}</h2>
                {tasks.length ? <ul className="planting-tasks">{tasks.map((plan) => (
                  <li key={plan._id}><strong>{plan.crop}</strong> <span className="muted">{plan.season}</span></li>
                ))}</ul> : <p className="muted">No matching crops this month.</p>}
              </section>
            })}
          </div>}

        <section className="card pad module-form">
          <h2>Estimate planting dates</h2>
          <form className="toolbar date-toolbar" onSubmit={estimate}>
            <label>Crop and season<select required value={plannedSchedule ? selected : ''} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Choose a schedule</option>
              {schedules.data.map((plan) => <option key={plan._id} value={plan._id}>{plan.crop} · {plan.season}</option>)}
            </select></label>
            <label>Sowing date<input type="date" value={sowingDate} onChange={(event) => setSowingDate(event.target.value)} required /></label>
            <button className="btn" disabled={busy || !plannedSchedule || !sowingDate}>Calculate dates</button>
          </form>
          {visibleResult?.error && <p className="alert" role="alert">{visibleResult.error}</p>}
          {visibleResult?.data && <div role="status">
            {!visibleResult.data.inSowingSeason && <p className="muted">This date falls outside the scheduled sowing months.</p>}
            <dl className="facts">
              <dt>Expected transplant</dt><dd>{visibleResult.data.transplantDate ? calendarDate(visibleResult.data.transplantDate) : 'Direct sow'}</dd>
              <dt>Expected harvest</dt><dd>{calendarDate(visibleResult.data.harvestDate)}</dd>
            </dl>
          </div>}
        </section>
        {user.role === 'admin' && <section>
          <h2>Manage crop schedules</h2>
          <div className="list">{schedules.data.map((plan) => <div className="card pad registry-row" key={plan._id}>
            <span><strong>{plan.crop}</strong> · {plan.season}</span>
            <div className="actions">
              <button className="btn ghost sm" onClick={() => setEditing(plan)} disabled={busy}>Edit</button>
              <button className="btn ghost sm danger" onClick={() => remove(plan)} disabled={busy}>Delete</button>
            </div>
          </div>)}</div>
        </section>}
      </>}
      {editing && <Modal title={editing === 'new' ? 'Add crop schedule' : 'Edit crop schedule'} onClose={() => setEditing(null)}>
        <ScheduleForm schedule={editing === 'new' ? null : editing} onSaved={() => {
          setEditing(null)
          setResult(null)
          setCrop('')
          schedules.reload()
        }} />
      </Modal>}
    </div>
  )
}
