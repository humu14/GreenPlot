import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errMsg, fmtDate } from '../api'
import { useAuth } from '../auth.jsx'

export default function SeedRequests() {
  const { user } = useAuth()
  const [type, setType] = useState('incoming')
  const [status, setStatus] = useState('')
  const [result, setResult] = useState(null)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const scope = `${user._id}:${type}:${status}:${revision}`
  const rows = result?.scope === scope ? result.rows : null

  useEffect(() => {
    const request = new AbortController()
    api
      .get('/seed-requests', {
        signal: request.signal,
        params: { [type === 'incoming' ? 'owner' : 'borrower']: user._id, ...(status && { status }) },
      })
      .then((r) => {
        setResult({ scope, rows: r.data })
        setError('')
      })
      .catch((e) => {
        if (request.signal.aborted) return
        setError(errMsg(e))
        setResult({ scope, rows: [] })
      })
    return () => request.abort()
  }, [scope, type, status, user._id])

  const act = async (id, action, body) => {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await api.patch(`/seed-requests/${id}/${action}`, body)
      setRevision((previous) => previous + 1)
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const markReturned = (r) => {
    const v = prompt(`How many ${r.seed?.unit || 'packet'}s are you returning? (you borrowed ${r.quantity})`, r.quantity)
    if (v === null) return
    const returnedQuantity = Number(v)
    if (!v.trim() || !Number.isSafeInteger(returnedQuantity) || returnedQuantity < 0) {
      setError('Enter a whole number of seeds returned, zero or more.')
      return
    }
    act(r._id, 'return', { returnedQuantity })
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Seed Requests</h1>
          <p className="muted">Approve requests for your seeds, and return what you borrowed.</p>
        </div>
      </div>
      <div className="toolbar">
        <div className="seg">
          <button className={type === 'incoming' ? 'on' : ''} onClick={() => setType('incoming')}>For my seeds</button>
          <button className={type === 'outgoing' ? 'on' : ''} onClick={() => setType('outgoing')}>I borrowed</button>
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {['pending', 'approved', 'declined', 'returned', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      {error && <div className="alert">{error}</div>}

      {rows === null ? (
        <p className="muted">Loading requests…</p>
      ) : rows.length === 0 ? (
        <div className="empty card"><div className="empty-icon">📬</div><p className="muted">No requests here.</p></div>
      ) : (
        <div className="list">
          {rows.map((r) => (
            <div key={r._id} className="card req">
              <div className="req-main">
                <div>
                  {r.seed ? <Link to={`/seeds/${r.seed._id}`}><strong>{r.seed.variety}</strong></Link> : <strong>Deleted listing</strong>}{' '}
                  <span className="chip">{r.seed?.cropType}</span>
                </div>
                <div className="muted small">
                  {r.quantity} {r.seed?.unit || 'packet'}(s) · {type === 'incoming' ? `from ${r.borrower?.name}` : `owner ${r.owner?.name}`} · requested {fmtDate(r.createdAt)}
                </div>
                {r.message && <p className="quote">“{r.message}”</p>}
              </div>
              <div className="req-side">
                <span className={`badge ${r.status}`}>{r.status === 'approved' ? 'on loan' : r.status}</span>
                <div className="actions">
                  {type === 'incoming' && r.status === 'pending' && (
                    <>
                      <button className="btn sm" disabled={busy} onClick={() => act(r._id, 'approve')}>Approve</button>
                      <button className="btn ghost sm danger" disabled={busy} onClick={() => act(r._id, 'decline')}>Decline</button>
                    </>
                  )}
                  {type === 'outgoing' && r.status === 'pending' && (
                    <button className="btn ghost sm" disabled={busy} onClick={() => act(r._id, 'cancel')}>Cancel</button>
                  )}
                  {type === 'outgoing' && r.status === 'approved' && (
                    <button className="btn sm" disabled={busy} onClick={() => markReturned(r)}>Mark returned</button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
