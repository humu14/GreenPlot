import { useState } from 'react'
import api, { errMsg } from '../api'

export default function SeedForm({ seed, onSaved }) {
  const [form, setForm] = useState({
    cropType: seed?.cropType || '',
    variety: seed?.variety || '',
    quantity: seed?.quantity ?? 1,
    unit: seed?.unit || 'packet',
    harvestYear: seed?.harvestYear || new Date().getFullYear(),
    growingNotes: seed?.growingNotes || '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const body = { ...form, quantity: Number(form.quantity), harvestYear: Number(form.harvestYear) }
      const res = seed ? await api.put(`/seeds/${seed._id}`, body) : await api.post('/seeds', body)
      onSaved(res.data)
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="form-grid">
      {error && <div className="alert span-2">{error}</div>}
      <label>Crop type *<input required value={form.cropType} onChange={set('cropType')} placeholder="Chili" /></label>
      <label>Variety *<input required value={form.variety} onChange={set('variety')} placeholder="Bombay Morich" /></label>
      <label>Quantity *<input type="number" min={seed ? seed.quantity - seed.available : 1} required value={form.quantity} onChange={set('quantity')} /></label>
      <label>
        Unit
        <select disabled={seed && seed.available < seed.quantity} value={form.unit} onChange={set('unit')}>
          <option value="packet">Packets</option>
          <option value="gram">Grams</option>
          <option value="seed">Seeds</option>
        </select>
        {seed && seed.available < seed.quantity && <small>Unit locked while seeds are on loan.</small>}
      </label>
      <label>Harvest year *<input type="number" min="1990" max="2100" required value={form.harvestYear} onChange={set('harvestYear')} /></label>
      <span />
      <label className="span-2">
        Growing notes
        <textarea rows={3} value={form.growingNotes} onChange={set('growingNotes')} placeholder="Sun, spacing, germination tips…" />
      </label>
      <div className="span-2 actions">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : seed ? 'Save changes' : 'List seeds'}</button>
      </div>
    </form>
  )
}
