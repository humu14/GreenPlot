import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api, { errMsg, fmtDate } from '../api'
import { useResource } from '../useResource'

function ResultCard({ result, children }) {
  return (
    <article className="card identification-card">
      <img src={result.photoUrl} alt="Plant submitted for identification" loading="lazy" />
      <div className="pad">
        <div className="registry-row">
          <span className="muted small">{fmtDate(result.createdAt)}</span>
          {result.lowConfidence && <span className="badge pending">Low confidence</span>}
        </div>
        {result.suggestions.length > 0 ? <ul className="suggestions">
          {result.suggestions.map((suggestion, index) => (
            <li key={`${suggestion.species}-${index}`}>
              <div className="registry-row">
                <strong>{suggestion.species}</strong>
                <span className="chip">{Math.round(suggestion.confidence * 100)}%</span>
              </div>
              {suggestion.commonNames.length > 0 && <p className="muted">{suggestion.commonNames.join(', ')}</p>}
              {suggestion.care.map((tip) => <p className="small" key={tip}>{tip}</p>)}
              {index === 0 && !suggestion.care.length && <p className="muted small">Care notes are unavailable for this match.</p>}
            </li>
          ))}
        </ul> : <p>No plant match was found. Try a clear photo of a leaf or flower, or ask your garden community.</p>}
        {result.confirmations.length > 0 && (
          <p className="community-responses"><strong>Community responses</strong><br />{result.confirmations.join(' · ')}</p>
        )}
        {children}
      </div>
    </article>
  )
}

function ShareForm({ result, gardens, onShared }) {
  const [gardenId, setGardenId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!gardens.length) return <p className="small"><Link to="/gardens">Join a garden</Link> to ask its members for help.</p>

  return <form className="identification-action" onSubmit={async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api.put(`/identifications/${result._id}/share`, { gardenId })
      onShared()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }}>
    <label>Ask a garden community<select required value={gardenId} onChange={(e) => setGardenId(e.target.value)}>
      <option value="">Choose a garden</option>
      {gardens.map((garden) => <option key={garden._id} value={garden._id}>{garden.name}</option>)}
    </select></label>
    <button className="btn ghost sm" disabled={busy}>Share photo and result</button>
    {error && <p className="alert" role="alert">{error}</p>}
  </form>
}

export default function PlantIdentification() {
  const history = useResource('/identifications')
  const gardens = useResource('/gardens')
  const input = useRef(null)
  const [photo, setPhoto] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const memberships = gardens.data?.filter((garden) => garden.isMember)

  async function submit(e) {
    e.preventDefault()
    if (!photo || photo.size > 3 * 1024 * 1024) {
      setError('Select a JPEG, PNG, or WebP image up to 3 MB.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const data = new FormData()
      data.append('photo', photo)
      await api.post('/identifications', data)
      input.current.value = ''
      setPhoto(null)
      history.reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="page-head"><div><h1>Plant identification</h1><p className="muted">Identify a plant, weed, or seedling from a photo.</p></div></div>
      <form className="card pad side" onSubmit={submit}>
        <label>Plant photo<input ref={input} required type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => setPhoto(e.target.files[0] ?? null)} /></label>
        <p className="small muted">Your photo is sent to Plant.id for identification and saved to your history. You can choose to share low-confidence results with a garden.</p>
        {error && <p className="alert" role="alert">{error}</p>}
        <div><button className="btn" disabled={busy}>{busy ? 'Identifying…' : 'Identify plant'}</button></div>
      </form>
      <h2>Identification history</h2>
      {(history.error || gardens.error) && <p className="alert" role="alert">{history.error || gardens.error}</p>}
      {!history.data?.length && !history.error && <p className="muted">{history.data ? 'No identifications yet.' : 'Loading history…'}</p>}
      <div className="list" aria-live="polite">{history.data?.map((result) => (
        <ResultCard key={result._id} result={result}>
          {result.sharedAt && <Link to={`/gardens/${result.garden}/identifications`}>View in garden community</Link>}
          {result.lowConfidence && !result.sharedAt && memberships && <ShareForm result={result} gardens={memberships} onShared={history.reload} />}
        </ResultCard>
      ))}</div>
    </div>
  )
}

function ConfirmationForm({ result, onConfirmed }) {
  const [species, setSpecies] = useState(result.suggestions[0]?.species ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <form className="identification-action" onSubmit={async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api.post(`/identifications/${result._id}/confirmations`, { species })
      onConfirmed()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }}>
    <label>Confirm or suggest a species<input required maxLength={180} value={species} onChange={(e) => setSpecies(e.target.value)} /></label>
    <button className="btn ghost sm" disabled={busy}>Submit response</button>
    {error && <p className="alert" role="alert">{error}</p>}
  </form>
}

export function GardenIdentifications() {
  const { id } = useParams()
  const garden = useResource(`/gardens/${id}`)
  const shared = useResource(`/identifications/garden/${id}`)
  return (
    <div className="page">
      <Link className="back" to={`/gardens/${id}`}>← Garden</Link>
      <h1>Shared identifications</h1>
      {garden.data && <p className="muted">{garden.data.name}</p>}
      {shared.error && <p className="alert" role="alert">{shared.error}</p>}
      {!shared.error && !shared.data?.length && <p className="muted">{shared.data ? 'No garden members have shared a result yet.' : 'Loading results…'}</p>}
      <div className="list module-form">{shared.data?.map((result) => (
        <ResultCard key={result._id} result={result}>
          {result.canConfirm && <ConfirmationForm result={result} onConfirmed={shared.reload} />}
        </ResultCard>
      ))}</div>
    </div>
  )
}
