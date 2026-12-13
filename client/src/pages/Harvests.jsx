import { useState } from 'react'
import api, { errMsg } from '../api.js'
import { calendarDate, dateInput } from '../dates.js'
import Modal from '../components/Modal.jsx'
import { useResource } from '../useResource.js'

const qualities = ['excellent', 'good', 'fair', 'poor']
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 })
const blank = () => ({ crop: '', season: '', date: dateInput(), unit: 'kg', quantity: '', quality: 'good', note: '' })

function HarvestForm({ record, crops, seasons, onSaved, onClose }) {
  const [form, setForm] = useState(() => record ? { ...record, date: dateInput(new Date(record.date)) } : blank())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const change = ({ target }) => setForm((old) => ({ ...old, [target.name]: target.value }))

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = { ...form, quantity: Number(form.quantity) }
      if (record) await api.put(`/harvests/${record._id}`, data)
      else await api.post('/harvests', data)
      onSaved()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={record ? 'Edit harvest' : 'Log a harvest'} onClose={onClose}>
      {error && <div className="alert" role="alert">{error}</div>}
      <form className="form-grid" onSubmit={save}>
        <label>Crop
          <input name="crop" list="harvest-crops" value={form.crop} onChange={change} required maxLength={100} />
          <datalist id="harvest-crops">{crops.map((crop) => <option key={crop} value={crop} />)}</datalist>
        </label>
        <label>Season
          <input name="season" list="harvest-seasons" value={form.season} onChange={change} required maxLength={100} />
          <datalist id="harvest-seasons">{seasons.map((season) => <option key={season} value={season} />)}</datalist>
        </label>
        <label>Harvest date
          <input type="date" name="date" value={form.date} onChange={change} required />
        </label>
        <label>Quality
          <select name="quality" value={form.quality} onChange={change}>
            {qualities.map((quality) => <option key={quality} value={quality}>{quality}</option>)}
          </select>
        </label>
        <label>Unit
          <select name="unit" value={form.unit} onChange={change}>
            <option value="kg">Kilograms</option>
            <option value="count">Count</option>
          </select>
        </label>
        <label>Quantity
          <input type="number" name="quantity" value={form.quantity} onChange={change} required
            min={form.unit === 'kg' ? '0.001' : '1'} max="1000000" step={form.unit === 'kg' ? '0.001' : '1'} />
        </label>
        <label className="span-2">Note (optional)
          <textarea name="note" value={form.note} onChange={change} maxLength={2000} rows={3} />
        </label>
        <div className="actions span-2"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save harvest'}</button></div>
      </form>
    </Modal>
  )
}

export default function Harvests() {
  const [crop, setCrop] = useState('')
  const [season, setSeason] = useState('')
  const [year, setYear] = useState('')
  const [editor, setEditor] = useState(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const { data: options, error: optionsError, reload: reloadOptions } = useResource('/harvests')
  const years = [...new Set((options?.records ?? []).map((record) => dateInput(new Date(record.date)).slice(0, 4)))].sort().reverse()
  // Clear filters whose last matching record was edited or removed.
  if (options && crop && !options.crops.includes(crop)) setCrop('')
  if (options && season && !options.seasons.includes(season)) setSeason('')
  if (options && year && !years.includes(year)) setYear('')
  const query = new URLSearchParams()
  if (crop) query.set('crop', crop)
  if (season) query.set('season', season)
  if (year) query.set('year', year)
  const { data: filtered, error: loadError, reload } = useResource(query.size ? `/harvests?${query}` : null)
  const data = query.size ? filtered : options
  const dataError = query.size ? loadError : optionsError

  function refresh() {
    reloadOptions()
    reload()
  }

  async function remove(record) {
    if (!window.confirm(`Delete this ${record.crop} harvest?`)) return
    setError('')
    setDeleting(true)
    try {
      await api.delete(`/harvests/${record._id}`)
      refresh()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Harvest log</h1>
        <button className="btn" onClick={() => setEditor({})}>Log a harvest</button>
      </header>
      <div className="toolbar">
        <label>Crop
          <select value={crop} onChange={(event) => setCrop(event.target.value)}>
            <option value="">All crops</option>
            {options?.crops.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Season
          <select value={season} onChange={(event) => setSeason(event.target.value)}>
            <option value="">All seasons</option>
            {options?.seasons.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Year
          <select value={year} onChange={(event) => setYear(event.target.value)}>
            <option value="">All years</option>
            {years.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
      {(error || dataError) && <div className="alert" role="alert">{error || dataError}</div>}
      {!data && !dataError && <p className="muted">Loading harvests…</p>}
      {data?.totals.length > 0 && (
        <section aria-label="Harvest totals" className="stats">
          {data.totals.map(({ crop, kg, count }) => <div key={crop}>
            <strong>{crop}</strong>
            {kg > 0 && <span>{number.format(kg)} kg</span>}
            {count > 0 && <span>{number.format(count)} items</span>}
          </div>)}
        </section>
      )}
      {data?.records.length === 0 && <div className="card empty">No harvests found.</div>}
      {data?.records.length > 0 && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Crop</th><th>Season</th><th>Quantity</th><th>Quality</th><th>Note</th><th>Actions</th></tr></thead>
            <tbody>{data.records.map((record) => <tr key={record._id}>
              <td>{calendarDate(record.date)}</td><td>{record.crop}</td><td>{record.season}</td>
              <td>{number.format(record.quantity)} {record.unit === 'kg' ? 'kg' : 'items'}</td>
              <td>{record.quality}</td><td className="prewrap">{record.note || '—'}</td>
              <td><div className="actions">
                <button className="btn ghost sm" onClick={() => setEditor({ record })}>Edit</button>
                <button className="btn ghost danger sm" disabled={deleting} onClick={() => remove(record)}>Delete</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {editor && <HarvestForm record={editor.record} crops={options?.crops ?? []} seasons={options?.seasons ?? []}
        onClose={() => setEditor(null)} onSaved={() => { refresh(); setEditor(null) }} />}
    </div>
  )
}
