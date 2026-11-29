import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api, { errMsg, fmtDate } from '../api'
import Modal from '../components/Modal.jsx'
import JournalForm from '../components/JournalForm.jsx'
import { useAuth } from '../auth.jsx'

export default function Journals() {
  const nav = useNavigate()
  const { user } = useAuth()
  const [journals, setJournals] = useState([])
  const [filters, setFilters] = useState({ mine: 'true', search: '', garden: '', cropType: '', status: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const request = new AbortController()
    const t = setTimeout(() => {
      setLoading(true)
      const { mine, ...rest } = filters
      const params = Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value))
      if (mine) params.owner = user._id
      api
        .get('/journals', { params, signal: request.signal })
        .then((r) => {
          setJournals(r.data)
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

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Crop Journal</h1>
          <p className="muted">A dated, photo-rich history for every crop you grow.</p>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>+ New journal</button>
      </div>

      <div className="toolbar">
        <div className="seg">
          <button className={filters.mine === 'true' ? 'on' : ''} onClick={() => setFilters({ ...filters, mine: 'true' })}>My crops</button>
          <button className={filters.mine === '' ? 'on' : ''} onClick={() => setFilters({ ...filters, mine: '' })}>Garden feed</button>
        </div>
        <input
          className="grow"
          aria-label="Search journals"
          placeholder="Search crop, variety, garden, plot…"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
        <input aria-label="Garden" placeholder="Garden name" value={filters.garden} onChange={(e) => setFilters({ ...filters, garden: e.target.value })} />
        <input aria-label="Crop type" placeholder="Crop type" value={filters.cropType} onChange={(e) => setFilters({ ...filters, cropType: e.target.value })} />
        <select aria-label="Journal status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="harvested">Harvested</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {error && <div className="alert">{error}</div>}
      {loading && !journals.length ? (
        <p className="muted">Loading…</p>
      ) : journals.length === 0 ? (
        <div className="empty card">
          <div className="empty-icon">🪴</div>
          <h3>No journals yet</h3>
          <p className="muted">Start one for a crop you've just sown.</p>
          <button className="btn" onClick={() => setCreating(true)}>Create your first journal</button>
        </div>
      ) : (
        <div className="grid">
          {journals.map((j) => (
            <Link key={j._id} to={`/journals/${j._id}`} className="card tile">
              <div className="tile-img">
                {j.latestPhoto ? <img src={j.latestPhoto} alt="" /> : <span>🌿</span>}
                <span className={`badge ${j.status}`}>{j.status}</span>
              </div>
              <div className="tile-body">
                <h3>
                  {j.cropType} {j.variety && <span className="muted">· {j.variety}</span>}
                </h3>
                <p className="muted small">
                  {j.garden}
                  {j.plot && ` · Plot ${j.plot}`}
                </p>
                <div className="meta small">
                  <span>Sown {fmtDate(j.sowingDate)}</span>
                  <span>{j.entryCount} {j.entryCount === 1 ? 'entry' : 'entries'}</span>
                </div>
                {filters.mine !== 'true' && <p className="small muted">by {j.owner?.name}</p>}
              </div>
            </Link>
          ))}
        </div>
      )}

      {creating && (
        <Modal title="New crop journal" onClose={() => setCreating(false)}>
          <JournalForm onSaved={(j) => nav(`/journals/${j._id}`)} />
        </Modal>
      )}
    </div>
  )
}
