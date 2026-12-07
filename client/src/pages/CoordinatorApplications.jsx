import { useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errMsg } from '../api'
import { useAuth } from '../auth.jsx'
import { useResource } from '../useResource'

export default function CoordinatorApplications() {
  const { user } = useAuth()
  const admin = user.role === 'admin'
  const applications = useResource('/coordinator-applications')
  const gardens = useResource(admin ? null : '/gardens')
  const emptyForm = { gardenId: '', gardenName: '', area: user.area ?? '', note: '', proofUrl: '' }
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(action) {
    setError('')
    setBusy(true)
    try {
      await action()
      applications.reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  const change = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const hasPending = applications.data?.some(({ status }) => status === 'pending')
  return (
    <div className="page">
      <Link className="back" to="/gardens">← Gardens</Link>
      <h1>Coordinator applications</h1>
      {(error || applications.error || gardens.error) && <p className="alert" role="alert">{error || applications.error || gardens.error}</p>}
      {!admin && applications.data && !hasPending && (
        <form className="card pad form-grid module-form" onSubmit={(e) => {
          e.preventDefault()
          save(async () => { await api.post('/coordinator-applications', form); setForm(emptyForm) })
        }}>
          <label>Garden<select value={form.gardenId} onChange={change('gardenId')}>
            <option value="">Apply for an area</option>
            {gardens.data?.map((garden) => <option key={garden._id} value={garden._id}>{garden.name}{garden.area && ` · ${garden.area}`}</option>)}
          </select></label>
          {!form.gardenId && <>
            <label>Neighborhood or area<input required maxLength={120} value={form.area} onChange={change('area')} /></label>
            <label>Proposed garden name (optional)<input maxLength={120} value={form.gardenName} onChange={change('gardenName')} /></label>
          </>}
          <label className="span-2">Why are you applying?<textarea required maxLength={1200} rows={3} value={form.note} onChange={change('note')} /></label>
          <label className="span-2">Link to proof of your role<input required type="url" maxLength={1000} value={form.proofUrl} onChange={change('proofUrl')} /></label>
          <div className="span-2 actions"><button className="btn" disabled={busy}>Submit application</button></div>
        </form>
      )}
      <h2>{admin ? 'Applications to review' : 'Your applications'}</h2>
      {!applications.data?.length && !applications.error && <p className="muted">{applications.data ? 'No applications yet.' : 'Loading applications…'}</p>}
      <div className="list">{applications.data?.map((application) => (
        <article className="card pad" key={application._id}>
          <div className="registry-row">
            <h3>{application.garden ? application.gardenName : application.area || application.gardenName}</h3>
            <span className={`badge ${application.status}`}>{application.status}</span>
          </div>
          <p className="muted">{application.garden ? 'Garden assignment' : 'Area assignment'}</p>
          {!application.garden && application.area && application.gardenName && <p>Proposed garden {application.gardenName}</p>}
          {admin && <p>{application.applicant?.name} · {application.applicant?.email}</p>}
          <p className="prewrap">{application.note}</p>
          <a href={application.proofUrl} target="_blank" rel="noreferrer">View submitted proof</a>
          {admin && application.status === 'pending' && <div className="actions">
            <button className="btn ghost danger" disabled={busy} onClick={() => save(() => api.patch(`/coordinator-applications/${application._id}`, { status: 'rejected' }))}>Reject</button>
            <button className="btn" disabled={busy} onClick={() => save(() => api.patch(`/coordinator-applications/${application._id}`, { status: 'approved' }))}>Approve</button>
          </div>}
        </article>
      ))}</div>
    </div>
  )
}
