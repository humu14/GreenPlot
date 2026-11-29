import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errMsg, fmtDate } from '../api'
import { useAuth } from '../auth.jsx'
import Modal from '../components/Modal.jsx'
import SeedForm from '../components/SeedForm.jsx'

export default function SeedDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const nav = useNavigate()
  const [seed, setSeed] = useState(null)
  const [history, setHistory] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [req, setReq] = useState({ quantity: 1, message: '' })
  const [reqMsg, setReqMsg] = useState(null)

  const load = useCallback(() => {
    api.get(`/seeds/${id}`).then((r) => setSeed(r.data)).catch((e) => setError(errMsg(e)))
    api.get(`/seeds/${id}/history`).then((r) => setHistory(r.data)).catch(() => {})
  }, [id])
  useEffect(load, [load])

  if (error) return <div className="page"><div className="alert">{error}</div><Link to="/seeds">← Back</Link></div>
  if (!seed) return <div className="page muted">Loading…</div>

  const isOwner = seed.owner?._id === user._id

  const sendRequest = async (e) => {
    e.preventDefault()
    setReqMsg(null)
    try {
      await api.post(`/seeds/${id}/requests`, { borrower: user._id, quantity: Number(req.quantity), message: req.message })
      setReqMsg({ ok: true, text: 'Request sent! Track it under Seed Requests.' })
      setReq({ quantity: 1, message: '' })
    } catch (err) {
      setReqMsg({ ok: false, text: errMsg(err) })
    }
  }

  const remove = async () => {
    if (!confirm('Delete this seed listing?')) return
    try {
      await api.delete(`/seeds/${id}`)
      nav('/seeds')
    } catch (e) {
      alert(errMsg(e))
    }
  }

  return (
    <div className="page">
      <Link to="/seeds" className="back">← Seed library</Link>
      <div className="two-col">
        <div className="card pad">
          <div className="page-head">
            <div>
              <span className="chip">{seed.cropType}</span>
              <h1>{seed.variety}</h1>
              <p className="muted">
                Shared by {isOwner ? 'you' : seed.owner?.name}
                {seed.owner?.area && ` · ${seed.owner.area}`}
              </p>
            </div>
            {isOwner && (
              <div className="actions">
                <button className="btn ghost" onClick={() => setEditing(true)}>Edit</button>
                <button className="btn ghost danger" onClick={remove}>Delete</button>
              </div>
            )}
          </div>
          <div className="stats">
            <div><span className="stat-n">{seed.available}</span><span className="muted small">available ({seed.unit}s)</span></div>
            <div><span className="stat-n">{seed.quantity}</span><span className="muted small">total stock</span></div>
            <div><span className="stat-n">{seed.harvestYear}</span><span className="muted small">harvest year</span></div>
            <div><span className="stat-n">{history?.totalLoans ?? '–'}</span><span className="muted small">times borrowed</span></div>
          </div>
          <h3>Growing notes</h3>
          <p className="prewrap">{seed.growingNotes || <span className="muted">No notes added.</span>}</p>
        </div>

        {!isOwner && (
          <form className="card pad side" onSubmit={sendRequest}>
            <h3>Request a packet</h3>
            {seed.available === 0 ? (
              <p className="muted">Out of stock right now. Check back after the season.</p>
            ) : (
              <>
                <label>
                  Quantity ({seed.unit}s)
                  <input type="number" min="1" max={seed.available} required value={req.quantity} onChange={(e) => setReq({ ...req, quantity: e.target.value })} />
                </label>
                <label>
                  Message to owner
                  <textarea rows={3} value={req.message} onChange={(e) => setReq({ ...req, message: e.target.value })} placeholder="Where you'll grow it, when you'll return seeds…" />
                </label>
                <button className="btn">Send request</button>
              </>
            )}
            {reqMsg && <div className={reqMsg.ok ? 'alert ok' : 'alert'}>{reqMsg.text}</div>}
          </form>
        )}
      </div>

      <h2>Borrowing history</h2>
      {!history || history.history.length === 0 ? (
        <p className="muted">No one has borrowed this variety yet.</p>
      ) : (
        <div className="table-wrap card">
          <table>
            <thead>
              <tr><th>Borrower</th><th className="num">Qty</th><th>Borrowed</th><th>Status</th><th>Returned</th></tr>
            </thead>
            <tbody>
              {history.history.map((h) => (
                <tr key={h._id}>
                  <td>{h.borrower?.name}<div className="muted small">{h.borrower?.area}</div></td>
                  <td className="num">{h.quantity}</td>
                  <td>{fmtDate(h.decidedAt || h.createdAt)}</td>
                  <td><span className={`badge ${h.status}`}>{h.status === 'approved' ? 'on loan' : h.status}</span></td>
                  <td>{h.returnedAt ? `${fmtDate(h.returnedAt)} (${h.returnedQuantity})` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title="Edit seed listing" onClose={() => setEditing(false)}>
          <SeedForm
            seed={seed}
            onSaved={() => {
              setEditing(false)
              load()
            }}
          />
        </Modal>
      )}
    </div>
  )
}
