import { useState } from 'react'
import api, { errMsg, toInputDate } from '../api'
import { useAuth } from '../auth.jsx'

// Create (journal = null) or edit an existing crop journal
export default function JournalForm({ journal, onSaved }) {
  const { user } = useAuth()
  const [form, setForm] = useState({
    cropType: journal?.cropType || '',
    variety: journal?.variety || '',
    sowingDate: toInputDate(journal?.sowingDate) || toInputDate(new Date()),
    seedSource: journal?.seedSource || '',
    garden: journal?.garden || '',
    plot: journal?.plot || '',
    status: journal?.status || 'active',
    visibility: journal?.visibility || 'garden',
  })
  const [cover, setCover] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const fd = new FormData()
      Object.entries(form).forEach(([k, v]) => fd.append(k, v))
      if (!journal) fd.append('owner', user._id)
      if (cover) fd.append('coverPhoto', cover)
      const res = journal ? await api.put(`/journals/${journal._id}`, fd) : await api.post('/journals', fd)
      onSaved(res.data)
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="form-grid">
      {error && <div className="alert span-2">{error}</div>}
      <label>Crop type *<input required value={form.cropType} onChange={set('cropType')} placeholder="Tomato" /></label>
      <label>Variety<input value={form.variety} onChange={set('variety')} placeholder="Roma" /></label>
      <label>Sowing date *<input type="date" required value={form.sowingDate} onChange={set('sowingDate')} /></label>
      <label>Seed source<input value={form.seedSource} onChange={set('seedSource')} placeholder="Seed library, shop…" /></label>
      <label>Garden *<input required value={form.garden} onChange={set('garden')} placeholder="Banani Rooftop Garden" /></label>
      <label>Plot<input value={form.plot} onChange={set('plot')} placeholder="P-3" /></label>
      <label>
        Status
        <select value={form.status} onChange={set('status')}>
          <option value="active">Active</option>
          <option value="harvested">Harvested</option>
          <option value="failed">Failed</option>
        </select>
      </label>
      <label>
        Who can view
        <select value={form.visibility} onChange={set('visibility')}>
          <option value="garden">Garden members</option>
          <option value="private">Only me</option>
        </select>
      </label>
      <label className="span-2">
        Cover photo
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setCover(e.target.files[0] || null)} />
      </label>
      <div className="span-2 actions">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : journal ? 'Save changes' : 'Create journal'}</button>
      </div>
    </form>
  )
}
