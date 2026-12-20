import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errMsg } from '../api'
import { useAuth, useGardenAccess } from '../auth.jsx'
import { useResource } from '../useResource'
import GardenMap from '../components/GardenMap.jsx'
import GardenForm from '../components/GardenForm.jsx'
import GardenForecast from '../components/GardenForecast.jsx'
import Modal from '../components/Modal.jsx'

function GardenCard({ garden, onLocate }) {
  return (
    <article className="card pad garden-card">
      {garden.photos[0] && <img className="garden-cover" src={garden.photos[0]} alt={garden.name} />}
      <div>
        <p className="small muted">{garden.type}</p>
        <h3><Link to={`/gardens/${garden._id}`}>{garden.name}</Link></h3>
        <p>{garden.address}</p>
        {garden.area && <p className="muted">{garden.area}</p>}
        <p className="muted">{garden.freePlots} {garden.freePlots === 1 ? 'plot' : 'plots'} open for booking</p>
        <div className="garden-card-links">
          <a href={`mailto:${garden.contactEmail}`}>Contact coordinator</a>
          {onLocate && <a href="#garden-directory-map" onClick={() => onLocate(garden._id)}>Show on map</a>}
        </div>
      </div>
    </article>
  )
}

export default function Gardens() {
  const user = useGardenAccess()
  const navigate = useNavigate()
  const directory = useResource('/gardens')
  const canManage = ['coordinator', 'admin'].includes(user.role)
  const canRegister = user.role === 'admin' || (user.role === 'coordinator' && user.coordinatorAreas?.length > 0)
  const registry = useResource(canManage ? '/gardens?manage=true' : null)
  const [selected, setSelected] = useState('')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const select = useCallback((id) => setSelected(id), [])
  const gardens = useMemo(() => {
    const query = search.trim().toLowerCase()
    return directory.data?.filter((garden) => [garden.name, garden.area, garden.address]
      .some((value) => value?.toLowerCase().includes(query)))
  }, [directory.data, search])
  const featured = gardens?.find((garden) => garden._id === selected)

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Gardens and plots</h1><p className="muted">Find approved gardens, available plots, and coordinator contacts.</p></div>
        <div className="actions">
          <Link className="btn ghost" to="/coordinators">{user.role === 'admin' ? 'Review coordinator applications' : canRegister ? 'Coordinator applications' : 'Apply to register a garden'}</Link>
          {canRegister && <button className="btn" onClick={() => setCreating(true)}>Register garden</button>}
        </div>
      </div>
      {directory.error && <p className="alert" role="alert">{directory.error}</p>}
      <label className="garden-search">Search by garden name, area, or address
        <input type="search" value={search} onChange={(event) => {
          setSearch(event.target.value)
          setSelected('')
        }} />
      </label>
      <div id="garden-directory-map" className="card garden-map-card">
        <GardenMap gardens={gardens} onSelect={select} selectedId={selected} />
      </div>
      {featured && <div aria-live="polite" className="garden-selection"><GardenCard garden={featured} /></div>}
      <h2>Approved gardens</h2>
      {gardens?.length ? <div className="grid">{gardens.map((garden) => <GardenCard key={garden._id} garden={garden} onLocate={select} />)}</div>
        : !directory.error && <p className="muted" role="status">{!gardens ? 'Loading gardens…' : directory.data.length ? 'No gardens match your search.' : 'No gardens have been approved yet.'}</p>}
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
            {data.status === 'approved' && <Link className="btn ghost" to={`/workshops?garden=${id}`}>Workshops &amp; events</Link>}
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
        <h2>Location</h2>
        <section className="card garden-map-card">
          <GardenMap point={data} pointName={data.name} />
          <div className="pad registry-row">
            <p>{data.address}{data.area && ` · ${data.area}`}</p>
            <a className="btn ghost sm" target="_blank" rel="noreferrer"
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${data.latitude},${data.longitude}`)}`}>Get directions</a>
          </div>
        </section>
        {data.status === 'approved' && data.visitInstructions && <>
          <h2>Visit in person</h2>
          <section className="card pad">
            <p className="prewrap">{data.visitInstructions}</p>
            <a href={`mailto:${encodeURIComponent(data.contactEmail).replace('%40', '@')}?subject=${encodeURIComponent(`Visit request for ${data.name}`)}&body=${encodeURIComponent('Hello, I would like to visit the garden. My preferred date and time are: ')}`}>
              Email the coordinator to arrange a visit
            </a>
          </section>
        </>}
        {data.status === 'approved' && <GardenForecast id={id} />}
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
