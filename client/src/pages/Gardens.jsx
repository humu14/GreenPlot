import { useCallback, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errMsg } from '../api'
import { useAuth } from '../auth.jsx'
import { useResource } from '../useResource'
import GardenMap from '../components/GardenMap.jsx'
import GardenForm from '../components/GardenForm.jsx'
import Modal from '../components/Modal.jsx'

function GardenCard({ garden }) {
  return (
    <article className="card pad garden-card">
      {garden.photos[0] && <img className="garden-cover" src={garden.photos[0]} alt={garden.name} />}
      <div>
        <p className="small muted">{garden.type}</p>
        <h3><Link to={`/gardens/${garden._id}`}>{garden.name}</Link></h3>
        <p>{garden.address}</p>
        <p className="muted">{garden.freePlots} {garden.freePlots === 1 ? 'plot' : 'plots'} open for booking</p>
        <a href={`mailto:${garden.contactEmail}`}>Contact coordinator</a>
      </div>
    </article>
  )
}

export default function Gardens() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const directory = useResource('/gardens')
  const canManage = ['coordinator', 'admin'].includes(user.role)
  const registry = useResource(canManage ? '/gardens?manage=true' : null)
  const [selected, setSelected] = useState('')
  const [creating, setCreating] = useState(false)
  const select = useCallback((id) => setSelected(id), [])
  const featured = directory.data?.find((garden) => garden._id === selected)

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Gardens and plots</h1><p className="muted">Find approved gardens, available plots, and coordinator contacts.</p></div>
        <div className="actions">
          <Link className="btn ghost" to="/coordinators">{user.role === 'admin' ? 'Review coordinator applications' : 'Coordinator applications'}</Link>
          {canManage && <button className="btn" onClick={() => setCreating(true)}>Register garden</button>}
        </div>
      </div>
      {directory.error && <p className="alert" role="alert">{directory.error}</p>}
      <div className="card garden-map-card"><GardenMap gardens={directory.data} onSelect={select} /></div>
      {featured && <div aria-live="polite" className="garden-selection"><GardenCard garden={featured} /></div>}
      <h2>Approved gardens</h2>
      {directory.data?.length ? <div className="grid">{directory.data.map((garden) => <GardenCard key={garden._id} garden={garden} />)}</div>
        : !directory.error && <p className="muted">{directory.data ? 'No gardens have been approved yet.' : 'Loading gardens…'}</p>}
      {canManage && <>
        <h2>{user.role === 'admin' ? 'Garden review and management' : 'Gardens you manage'}</h2>
        {registry.error && <p className="alert" role="alert">{registry.error}</p>}
        {registry.data?.length ? <div className="list">{registry.data.map((garden) => (
          <div className="card pad registry-row" key={garden._id}>
            <Link to={`/gardens/${garden._id}`}>{garden.name}</Link>
            <span className={`badge ${garden.status}`}>{garden.status}</span>
          </div>
        ))}</div> : !registry.error && <p className="muted">{registry.data ? 'No managed gardens yet.' : 'Loading registry…'}</p>}
      </>}
      {creating && <Modal title="Register a garden" onClose={() => setCreating(false)}>
        <GardenForm onSaved={(garden) => {
          setCreating(false)
          navigate(`/gardens/${garden._id}`)
        }} />
      </Modal>}
    </div>
  )
}

export function GardenDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const garden = useResource(`/gardens/${id}`)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const data = garden.data

  async function act(action) {
    setBusy(true)
    setError('')
    try {
      if (action === 'join') await api.put(`/gardens/${id}/membership`)
      else await api.patch(`/gardens/${id}/review`, { status: action })
      garden.reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <Link to="/gardens" className="back">← Gardens</Link>
      {(garden.error || error) && <p className="alert" role="alert">{garden.error || error}</p>}
      {!data && !garden.error && <p className="muted">Loading garden…</p>}
      {data && <>
        <div className="page-head">
          <div><p className="small muted">{data.type}</p><h1>{data.name}</h1><p>{data.address}</p></div>
          <div className="actions">
            {data.canManage && <button className="btn ghost" onClick={() => setEditing(true)}>Edit garden and plots</button>}
            {data.status === 'approved' && <Link className="btn ghost" to={`/plot-bookings?garden=${id}`}>Check plot availability</Link>}
            {data.status === 'approved' && !data.isMember && <button className="btn" disabled={busy} onClick={() => act('join')}>Join garden</button>}
            {data.status === 'approved' && data.isMember && <Link className="btn" to={`/gardens/${id}/identifications`}>Shared identifications</Link>}
          </div>
        </div>
        <section className="card pad">
          <div className="registry-row">
            <strong>{data.freePlots} {data.freePlots === 1 ? 'plot' : 'plots'} open for booking</strong>
            <span className={`badge ${data.status}`}>{data.status}</span>
          </div>
          <dl className="facts"><dt>Total area</dt><dd>{data.totalArea} m²</dd><dt>Water source</dt><dd>{data.waterSource}</dd><dt>Coordinator</dt><dd><a href={`mailto:${data.contactEmail}`}>{data.contactEmail}</a></dd></dl>
          <h3>Garden rules</h3><p className="prewrap">{data.rules}</p>
          {data.photos.length > 0 && <div className="garden-gallery">{data.photos.map((photo, index) => <img key={photo} src={photo} alt={`${data.name}, photo ${index + 1}`} />)}</div>}
          {data.status === 'pending' && user.role === 'admin' && <div className="actions">
            <button className="btn ghost danger" disabled={busy} onClick={() => act('rejected')}>Reject</button>
            <button className="btn" disabled={busy} onClick={() => act('approved')}>Approve garden</button>
          </div>}
        </section>
        <h2>Plots</h2>
        <div className="table-wrap card"><table>
          <thead><tr><th>Plot</th><th>Size</th><th>Sunlight</th><th>Availability</th></tr></thead>
          <tbody>{[...data.plots].sort((a, b) => a.number - b.number).map((plot) => (
            <tr key={plot.number}><td>{plot.number}</td><td>{plot.size} m²</td><td>{plot.sunlight}</td><td>{plot.available ? 'Open for booking' : 'Unavailable'}</td></tr>
          ))}</tbody>
        </table></div>
        {editing && <Modal title="Edit garden" onClose={() => setEditing(false)}><GardenForm garden={data} onSaved={() => { setEditing(false); garden.reload() }} /></Modal>}
      </>}
    </div>
  )
}
