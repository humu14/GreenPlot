import JournalPhoto from '../components/JournalPhoto.jsx'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errMsg, fmtDate, toInputDate } from '../api'
import { dateInput } from '../dates.js'
import { useAuth } from '../auth.jsx'
import Modal from '../components/Modal.jsx'
import JournalForm from '../components/JournalForm.jsx'

const STAGES = ['seed', 'germination', 'seedling', 'vegetative', 'flowering', 'fruiting', 'harvest', 'other']

function EntryForm({ crop, journalId, entry, onSaved }) {
  const [form, setForm] = useState({
    date: toInputDate(entry?.date || new Date()),
    note: entry?.note || '',
    stage: entry?.stage || 'seedling',
  })
  const [files, setFiles] = useState([])
  const [remove, setRemove] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const tooManyPhotos = (entry?.photos.length ?? 0) - remove.length + files.length > 5 && files.length > 0

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const fd = new FormData()
      Object.entries(form).forEach(([k, v]) => fd.append(k, v))
      files.forEach((f) => fd.append('photos', f))
      if (remove.length) fd.append('removePhotos', JSON.stringify(remove))
      if (entry) await api.put(`/journals/${journalId}/entries/${entry._id}`, fd)
      else await api.post(`/journals/${journalId}/entries`, fd)
      onSaved()
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="form-grid">
      {error && <div className="alert span-2">{error}</div>}
      <label>Date *<input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
      <label>
        Growth stage
        <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
          {STAGES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
      </label>
      <label className="span-2">
        Notes *
        <textarea required rows={4} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="What changed? Watering, pests, height…" />
      </label>
      {entry?.photos?.length > 0 && (
        <div className="span-2">
          <span className="label-text">Current photos (click to remove)</span>
          <div className="thumbs">
            {entry.photos.map((p) => (
              <button
                type="button"
                key={p}
                className={`thumb ${remove.includes(p) ? 'removing' : ''}`}
                onClick={() => setRemove(remove.includes(p) ? remove.filter((x) => x !== p) : [...remove, p])}
              >
                <JournalPhoto src={p} crop={crop} />
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="span-2">
        Add photos (up to 5 per entry)
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(e) => setFiles([...e.target.files])} />
      </label>
      {tooManyPhotos && <div className="alert span-2">Choose fewer new photos or remove some existing photos.</div>}
      <div className="span-2 actions">
        <button className="btn" disabled={busy || tooManyPhotos}>{busy ? 'Saving…' : entry ? 'Save entry' : 'Add entry'}</button>
      </div>
    </form>
  )
}

export default function JournalDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const nav = useNavigate()
  const [journal, setJournal] = useState(null)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null) // 'edit' | 'entry' | entry object
  const [lightbox, setLightbox] = useState(null)

  const load = useCallback(() => {
    api.get(`/journals/${id}`).then((r) => setJournal(r.data)).catch((e) => setError(errMsg(e)))
  }, [id])
  useEffect(load, [load])

  if (error) return <div className="page"><div className="alert">{error}</div><Link to="/journals">← Back</Link></div>
  if (!journal) return <div className="page muted">Loading…</div>

  const isOwner = journal.owner?._id === user._id
  const sowingDay = Date.parse(toInputDate(journal.sowingDate))
  const days = Math.max(0, (Date.parse(dateInput()) - sowingDay) / 86400000)

  const removeJournal = async () => {
    if (!confirm('Delete this journal and all its entries? This cannot be undone.')) return
    try {
      await api.delete(`/journals/${id}`)
      nav('/journals')
    } catch (e) {
      alert(errMsg(e))
    }
  }
  const removeEntry = async (entryId) => {
    if (!confirm('Delete this entry?')) return
    try {
      await api.delete(`/journals/${id}/entries/${entryId}`)
      load()
    } catch (e) {
      alert(errMsg(e))
    }
  }
  const closeAndReload = () => {
    setModal(null)
    load()
  }

  return (
    <div className="page">
      <Link to="/journals" className="back">← All journals</Link>
      <div className="card hero">
        <JournalPhoto className="hero-img" src={journal.coverPhoto} crop={journal.cropType} />
        <div className="hero-body">
          <div className="page-head">
            <div>
              <h1>
                {journal.cropType} {journal.variety && <span className="muted">· {journal.variety}</span>}
              </h1>
              <p className="muted">
                {journal.garden}
                {journal.plot && ` · Plot ${journal.plot}`} · by {journal.owner?.name}
              </p>
            </div>
            {isOwner && (
              <div className="actions">
                <button className="btn ghost" onClick={() => setModal('edit')}>Edit</button>
                <button className="btn danger ghost" onClick={removeJournal}>Delete</button>
              </div>
            )}
          </div>
          <div className="stats">
            <div><span className="stat-n">{days}</span><span className="muted small">days since sowing</span></div>
            <div><span className="stat-n">{journal.entries.length}</span><span className="muted small">entries</span></div>
            <div><span className="stat-n">{journal.entries.reduce((n, e) => n + e.photos.length, 0)}</span><span className="muted small">photos</span></div>
            <div><span className={`badge ${journal.status}`}>{journal.status}</span><span className="muted small">{journal.visibility === 'private' ? 'Private' : 'Visible to garden'}</span></div>
          </div>
          <dl className="facts small">
            <dt>Sown</dt><dd>{fmtDate(journal.sowingDate)}</dd>
            <dt>Seed source</dt><dd>{journal.seedSource || '—'}</dd>
          </dl>
        </div>
      </div>

      <div className="page-head">
        <h2>Growth timeline</h2>
        {isOwner && <button className="btn" onClick={() => setModal('entry')}>+ Add entry</button>}
      </div>

      {journal.entries.length === 0 ? (
        <div className="empty card"><div className="empty-icon">📸</div><p className="muted">No entries yet. Log your first observation.</p></div>
      ) : (
        <ol className="timeline">
          {journal.entries.map((e) => (
            <li key={e._id} className="card entry">
              <div className="entry-head">
                <div>
                  <strong>{fmtDate(e.date)}</strong> <span className="chip">{e.stage}</span>
                </div>
                {isOwner && (
                  <div className="actions">
                    <button className="btn ghost sm" onClick={() => setModal(e)}>Edit</button>
                    <button className="btn ghost sm danger" onClick={() => removeEntry(e._id)}>Delete</button>
                  </div>
                )}
              </div>
              <p className="entry-note">{e.note}</p>
              {e.photos.length > 0 && (
                <div className="thumbs">
                  {e.photos.map((p) => (
                    <button key={p} className="thumb" onClick={() => setLightbox(p)}><JournalPhoto src={p} crop={journal.cropType} /></button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {modal === 'edit' && (
        <Modal title="Edit journal" onClose={() => setModal(null)}>
          <JournalForm journal={journal} onSaved={closeAndReload} />
        </Modal>
      )}
      {modal && modal !== 'edit' && (
        <Modal title={modal === 'entry' ? 'New entry' : 'Edit entry'} onClose={() => setModal(null)}>
          <EntryForm crop={journal.cropType} journalId={id} entry={modal === 'entry' ? null : modal} onSaved={closeAndReload} />
        </Modal>
      )}
      {lightbox && (
        <div className="modal-backdrop" onClick={() => setLightbox(null)}>
          <JournalPhoto className="lightbox" src={lightbox} crop={journal.cropType} />
        </div>
      )}
    </div>
  )
}
