import { useCallback, useState } from 'react'
import api, { errMsg } from '../api'
import { useAuth } from '../auth.jsx'
import GardenMap from './GardenMap.jsx'

const photoTypes = 'image/jpeg,image/png,image/webp'
const firstPlot = { number: 1, size: '', sunlight: 'full sun', available: true }
const sunlightLevels = ['full sun', 'partial shade', 'full shade']

export default function GardenForm({ garden, application, onSaved }) {
  const { user } = useAuth()
  const admin = user.role === 'admin'
  const areas = user.coordinatorAreas ?? []
  const [form, setForm] = useState(() => ({
    name: garden?.name ?? application?.gardenName ?? '', type: garden?.type ?? '',
    address: garden?.address ?? application?.gardenAddress ?? '',
    area: garden?.area ?? application?.area ?? (!garden && areas.length === 1 ? areas[0] : ''),
    totalArea: garden?.totalArea ?? '', waterSource: garden?.waterSource ?? '', rules: garden?.rules ?? '',
    latitude: garden?.latitude ?? '', longitude: garden?.longitude ?? '', contactEmail: garden?.contactEmail ?? '',
    visitInstructions: garden?.visitInstructions ?? '',
    plots: garden?.plots ?? [firstPlot],
  }))
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  const pickPoint = useCallback((latitude, longitude) => {
    setForm((current) => ({ ...current, latitude, longitude }))
  }, [])
  const changePlot = (index, fields) => {
    setForm((current) => ({ ...current, plots: current.plots.map((plot, row) => row === index ? { ...plot, ...fields } : plot) }))
  }
  const addPlot = () => setForm((current) => ({
    ...current,
    plots: [...current.plots, { ...firstPlot, number: Math.max(...current.plots.map((plot) => Number(plot.number))) + 1 }],
  }))
  const point = form.latitude !== '' && form.longitude !== '' ? { latitude: Number(form.latitude), longitude: Number(form.longitude) } : null

  async function submit(event) {
    event.preventDefault()
    if (!point || files.length > 3 || files.some((file) => file.size > 3 * 1024 * 1024)) {
      setError('Pin a location and select up to three photos, each no larger than 3 MB.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const data = new FormData()
      data.append('garden', JSON.stringify({
        ...form, ...point, totalArea: Number(form.totalArea),
        area: (garden && !admin) || !form.area ? undefined : form.area,
        plots: form.plots.map((plot) => ({ ...plot, number: Number(plot.number), size: Number(plot.size) })),
      }))
      for (const file of files) data.append('photos', file)
      const result = garden ? await api.put(`/gardens/${garden._id}`, data) : await api.post('/gardens', data)
      onSaved(result.data)
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form-grid" onSubmit={submit}>
      {error && <div className="alert span-2" role="alert">{error}</div>}
      <label>Garden name<input required maxLength={120} value={form.name} onChange={change('name')} /></label>
      <label>Garden type<input required maxLength={80} value={form.type} onChange={change('type')} /></label>
      <label className="span-2">Address<input required maxLength={250} value={form.address} onChange={change('address')} /></label>
      {admin ? <label className="span-2">Neighborhood or area<input required={!garden || Boolean(garden.area)} maxLength={120}
        value={form.area} onChange={change('area')} /></label>
        : garden ? <label className="span-2">Neighborhood or area<input readOnly value={garden.area ?? ''} /></label>
          : <label className="span-2">Approved area<select required value={form.area} onChange={change('area')}>
            <option value="">Choose an area</option>
            {areas.map((area) => <option key={area}>{area}</option>)}
          </select></label>}
      <label>Total area (m²)<input required type="number" min="0.01" step="0.01" value={form.totalArea} onChange={change('totalArea')} /></label>
      <label>Water source<input required maxLength={160} value={form.waterSource} onChange={change('waterSource')} /></label>
      <label className="span-2">Public coordinator email<input required type="email" maxLength={254} value={form.contactEmail} onChange={change('contactEmail')} /></label>
      <label className="span-2">In-person visit instructions
        <textarea maxLength={600} rows={2} value={form.visitInstructions} onChange={change('visitInstructions')} />
        <span className="small">Add visiting hours or meeting instructions to let gardeners request a visit by email.</span>
      </label>
      <label className="span-2">Garden rules<textarea required maxLength={3000} rows={3} value={form.rules} onChange={change('rules')} /></label>
      <div className="span-2">
        <p className="small muted">Click the map to pin the garden or enter its coordinates below.</p>
        <GardenMap point={point} onPick={pickPoint} />
      </div>
      <label>Latitude<input required type="number" min="-85" max="85" step="any" value={form.latitude} onChange={change('latitude')} /></label>
      <label>Longitude<input required type="number" min="-180" max="180" step="any" value={form.longitude} onChange={change('longitude')} /></label>
      <fieldset className="span-2 plot-fields">
        <legend>Plots</legend>
        {form.plots.map((plot, index) => (
          <div className="plot-row" key={index}>
            <label>Number<input required type="number" min="1" value={plot.number} onChange={(e) => changePlot(index, { number: e.target.value })} /></label>
            <label>Size (m²)<input required type="number" min="0.01" step="0.01" value={plot.size} onChange={(e) => changePlot(index, { size: e.target.value })} /></label>
            <label>Sunlight<select value={plot.sunlight} onChange={(e) => changePlot(index, { sunlight: e.target.value })}>
              {sunlightLevels.map((level) => <option key={level}>{level}</option>)}
            </select></label>
            <label className="check"><input type="checkbox" checked={plot.available} onChange={(e) => changePlot(index, { available: e.target.checked })} /> Open for booking</label>
            <button className="btn ghost sm" type="button" disabled={form.plots.length === 1} onClick={() => setForm((current) => ({ ...current, plots: current.plots.filter((_, row) => row !== index) }))}>Remove</button>
          </div>
        ))}
        <button className="btn ghost sm" type="button" disabled={form.plots.length >= 100} onClick={addPlot}>Add plot</button>
      </fieldset>
      <label className="span-2">{garden?.photos.length ? 'Replace garden photos' : 'Garden photos'}
        <input type="file" accept={photoTypes} multiple onChange={(e) => setFiles(Array.from(e.target.files))} />
        <span className="small">Up to three photos, 3 MB each</span>
      </label>
      <div className="actions span-2"><button className="btn" disabled={busy}>{busy ? 'Saving…' : garden && garden.status !== 'rejected' ? 'Save garden' : 'Submit for review'}</button></div>
    </form>
  )
}
