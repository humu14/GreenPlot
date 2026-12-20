import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api, { errMsg } from '../api'
import { useGardenAccess } from '../auth.jsx'
import GardenForm from '../components/GardenForm.jsx'
import Modal from '../components/Modal.jsx'
import { useResource } from '../useResource'

export default function CoordinatorApplications() {
  const user = useGardenAccess()
  const navigate = useNavigate()
  const [registration, setRegistration] = useState(null)
  const admin = user.role === 'admin'
  const applications = useResource('/coordinator-applications')
  const emptyForm = { requestNewGarden: true, gardenName: '', gardenAddress: '', area: user.area ?? '', note: '', proofUrl: '' }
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
      {!admin && <p>Garden owners can apply to coordinate their area. Once an admin approves your application, you can register your garden for review.</p>}
      {!admin && hasPending && <p role="status">Waiting for admin review. <a href="/coordinators">Check status</a></p>}
      {(error || applications.error) && <p className="alert" role="alert">{error || applications.error}</p>}
      {!admin && applications.data && !hasPending && (
        <form className="card pad form-grid module-form" onSubmit={(e) => {
          e.preventDefault()
          save(async () => { await api.post('/coordinator-applications', form); setForm(emptyForm) })
        }}>
          <label>Applicant name<input readOnly value={user.name} /></label>
          <label>Account email<input readOnly type="email" value={user.email} /></label>
          <label className="check span-2"><input type="checkbox" checked={form.requestNewGarden}
            onChange={(e) => setForm({ ...form, requestNewGarden: e.target.checked })} /> Request to register a new garden</label>
          <label>Neighborhood or area<input required maxLength={120} value={form.area} onChange={change('area')} /></label>
          <label>Proposed garden name{!form.requestNewGarden && ' (optional)'}<input required={form.requestNewGarden} maxLength={120} value={form.gardenName} onChange={change('gardenName')} /></label>
          {form.requestNewGarden && <label className="span-2">Garden address<input required maxLength={250} value={form.gardenAddress} onChange={change('gardenAddress')} /></label>}
          <label className="span-2">Why are you applying?<textarea required maxLength={1200} rows={3} value={form.note} onChange={change('note')} /></label>
          <label className="span-2">HTTPS link to proof of ownership or role<input required type="url" maxLength={1000} value={form.proofUrl} onChange={change('proofUrl')} /></label>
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
          {application.garden && <p className="muted">{application.status === 'pending'
            ? 'This application needs to be rejected so the applicant can apply for an area.'
            : 'Past garden application'}</p>}
          {application.requestNewGarden && <p><strong>New garden request</strong></p>}
          {!application.garden && application.area && application.gardenName && <p>Proposed garden · {application.gardenName}</p>}
          {application.gardenAddress && <p>Garden address · {application.gardenAddress}</p>}
          {admin && <p>{application.applicant?.name} · {application.applicant?.email}</p>}
          <p className="prewrap">{application.note}</p>
          <a href={application.proofUrl} target="_blank" rel="noreferrer">View submitted proof</a>
          {application.status === 'approved' && user.role === 'coordinator' &&
            user.coordinatorAreas?.includes(application.area) && <div className="actions">
              <button className="btn" onClick={() => setRegistration(application)}>Register garden</button>
            </div>}
          {admin && application.status === 'pending' && <div className="actions">
            <button className="btn ghost danger" disabled={busy} onClick={() => save(() => api.patch(`/coordinator-applications/${application._id}`, { status: 'rejected' }))}>Reject</button>
            {!application.garden && application.area && <button className="btn" disabled={busy} onClick={() => save(() => api.patch(`/coordinator-applications/${application._id}`, { status: 'approved' }))}>Approve</button>}
          </div>}
        </article>
      ))}</div>
      {registration && <Modal title="Register a garden" onClose={() => setRegistration(null)}>
        <GardenForm application={registration} onSaved={garden => navigate(`/gardens/${garden._id}`)} />
      </Modal>}
    </div>
  )
}
