import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api, { errMsg } from '../api'
import { useAuth } from '../auth.jsx'
import Modal from '../components/Modal.jsx'
import SeedForm from '../components/SeedForm.jsx'

export default function SeedLibrary() {
  const { user } = useAuth()
  const nav = useNavigate()
  const [seeds, setSeeds] = useState([])
  const [cropTypes, setCropTypes] = useState([])
  const [filters, setFilters] = useState({ search: '', cropType: '', availableOnly: '', mine: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    api.get('/seeds/crop-types').then((r) => setCropTypes(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    const request = new AbortController()
    const t = setTimeout(() => {
      setLoading(true)
      const { mine, ...rest } = filters
      const params = Object.fromEntries(Object.entries(rest).filter(([, v]) => v))
      if (mine) params.owner = user._id
      api
        .get('/seeds', { params, signal: request.signal })
        .then((r) => {
          setSeeds(r.data)
          setError('')
        })
        .catch((e) => { if (!request.signal.aborted) setError(errMsg(e)) })
        .finally(() => { if (!request.signal.aborted) setLoading(false) })
    }, 250)
    return () => {
      clearTimeout(t)
      request.abort()
    }
  }, [filters, user._id])

  const toggle = (k) => setFilters({ ...filters, [k]: filters[k] ? '' : 'true' })

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Seed Library</h1>
          <p className="muted">Borrow seeds from neighbours, return saved seeds after the season.</p>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>+ Share seeds</button>
      </div>

      <div className="toolbar">
        <input
          className="grow"
          placeholder="Search variety, crop or notes…"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
        <select value={filters.cropType} onChange={(e) => setFilters({ ...filters, cropType: e.target.value })}>
          <option value="">All crop types</option>
          {cropTypes.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={!!filters.availableOnly} onChange={() => toggle('availableOnly')} /> In stock</label>
        <label className="check"><input type="checkbox" checked={!!filters.mine} onChange={() => toggle('mine')} /> My listings</label>
      </div>

      {error && <div className="alert">{error}</div>}
      {loading && !seeds.length ? (
        <p className="muted">Loading…</p>
      ) : seeds.length === 0 ? (
        <div className="empty card">
          <div className="empty-icon">🌰</div>
          <h3>No seeds found</h3>
          <p className="muted">Try another filter, or share some of your own.</p>
        </div>
      ) : (
        <div className="table-wrap card">
          <table>
            <thead>
              <tr>
                <th>Variety</th>
                <th>Crop</th>
                <th className="num">Available</th>
                <th>Harvest</th>
                <th>Owner</th>
                <th className="num">Loans</th>
              </tr>
            </thead>
            <tbody>
              {seeds.map((s) => (
                <tr key={s._id} onClick={() => nav(`/seeds/${s._id}`)} className="clickable">
                  <td><Link to={`/seeds/${s._id}`} onClick={(e) => e.stopPropagation()}><strong>{s.variety}</strong></Link></td>
                  <td><span className="chip">{s.cropType}</span></td>
                  <td className="num">
                    <span className={s.available ? '' : 'muted'}>{s.available}</span>
                    <span className="muted"> / {s.quantity} {s.unit}{s.quantity === 1 ? '' : 's'}</span>
                    <div className="bar"><span style={{ width: `${s.quantity ? (s.available / s.quantity) * 100 : 0}%` }} /></div>
                  </td>
                  <td>{s.harvestYear}</td>
                  <td>{s.owner?._id === user._id ? <span className="chip you">You</span> : s.owner?.name}<div className="muted small">{s.owner?.area}</div></td>
                  <td className="num">{s.timesBorrowed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {creating && (
        <Modal title="Share seeds" onClose={() => setCreating(false)}>
          <SeedForm onSaved={(s) => nav(`/seeds/${s._id}`)} />
        </Modal>
      )}
    </div>
  )
}
