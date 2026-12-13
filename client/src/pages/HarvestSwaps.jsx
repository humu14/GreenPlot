import { useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errMsg } from '../api.js'
import { gardenDateTime } from '../dates.js'
import Modal from '../components/Modal.jsx'
import { useResource } from '../useResource.js'

function ListingForm({ gardens, onClose, onSaved }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function create(event) {
    event.preventDefault()
    const form = event.currentTarget
    const listing = Object.fromEntries(new FormData(form))
    delete listing.photos
    const files = Array.from(form.elements.photos.files)
    if (files.length > 3 || files.some((file) => file.size > 3 * 1024 * 1024)) {
      setError('Choose up to three photos of 3 MB each.')
      return
    }
    const data = new FormData()
    data.append('listing', JSON.stringify(listing))
    files.forEach((file) => data.append('photos', file))
    setBusy(true)
    setError('')
    try {
      await api.post('/harvest-swaps', data)
      onSaved()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="List surplus harvest" onClose={onClose}>
      {error && <p className="alert" role="alert">{error}</p>}
      <form className="form-grid" onSubmit={create}>
        <label>Produce<input name="produce" maxLength={120} required /></label>
        <label>Quantity<input name="quantity" maxLength={80} placeholder="2 kg or 12 pieces" required /></label>
        <label>Garden<select name="garden" required>
          {gardens.map((garden) => <option key={garden._id} value={garden._id}>{garden.name}</option>)}
        </select></label>
        <label>Offer type<select name="mode">
          <option value="swap">Swap</option><option value="giveaway">Free giveaway</option>
        </select></label>
        <label className="span-2">Description (optional)<textarea name="description" maxLength={1500} rows={3} /></label>
        <label>Pickup starts (Dhaka)<input type="datetime-local" name="pickupStartsAt" required /></label>
        <label>Pickup ends (Dhaka)<input type="datetime-local" name="pickupEndsAt" required /></label>
        <label className="span-2">Pickup details for the accepted requester
          <textarea name="pickupDetails" maxLength={500} required rows={2} />
        </label>
        <label className="span-2">Produce photos (up to three)
          <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required />
        </label>
        <div className="actions span-2"><button className="btn" disabled={busy}>{busy ? 'Submitting…' : 'Submit for review'}</button></div>
      </form>
    </Modal>
  )
}

function RequestForm({ listing, onClose, onSaved }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function request(event) {
    event.preventDefault()
    const { message } = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      await api.post(`/harvest-swaps/${listing._id}/requests`, { message })
      onSaved()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={`Request ${listing.produce}`} onClose={onClose}>
      {error && <p className="alert" role="alert">{error}</p>}
      <form onSubmit={request} className="list">
        <label>{listing.mode === 'swap' ? 'What can you offer in return?' : 'Message (optional)'}
          <textarea name="message" rows={3} maxLength={1000} />
        </label>
        <div className="actions"><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button></div>
      </form>
    </Modal>
  )
}

function Trust({ score }) {
  return <span className="muted small">{score
    ? ` · ${score.average.toFixed(1)}/5 from ${score.count} ${score.count === 1 ? 'rating' : 'ratings'}` : ' · No ratings yet'}</span>
}

const confirmationMessages = {
  sent: 'Pickup confirmation emails sent.',
  retry: 'Pickup details are available here. The confirmation emails can be retried.',
  unconfigured: 'Pickup details are available here. Email is unavailable until Resend is configured.',
  expired: 'Pickup details are available here. The email retry window has closed.',
}

function SwapCard({ swap, busy, act, onRequest }) {
  const path = `/harvest-swaps/${swap._id}`
  const open = swap.status === 'open' && new Date(swap.pickupEndsAt) > new Date()
  return (
    <article className="card pad list">
      <div className="entry-head">
        <h2>{swap.produce}</h2>
        <span className={`badge ${swap.status === 'open' ? 'approved' : swap.status}`}>{swap.status}</span>
      </div>
      <p>{swap.quantity} · {swap.mode === 'swap' ? 'Swap' : 'Free giveaway'} · <Link to={`/gardens/${swap.garden._id}`}>{swap.garden.name}</Link></p>
      <p>{swap.owner}<Trust score={swap.trust} /></p>
      <p className="muted">Pickup {gardenDateTime(swap.pickupStartsAt)} – {gardenDateTime(swap.pickupEndsAt)} (Dhaka)</p>
      {swap.description && <p className="prewrap">{swap.description}</p>}
      {swap.photos.length > 0 && <div className="garden-gallery">
        {swap.photos.map((url, index) => <img key={url} src={url} alt={`${swap.produce}, photo ${index + 1}`} loading="lazy" />)}
      </div>}
      {swap.pickupDetails && <p className="prewrap"><strong>Pickup details</strong> {swap.pickupDetails}</p>}
      {swap.confirmation && <p className="muted small">{confirmationMessages[swap.confirmation]}</p>}
      {swap.ownRequest && <p>Your request <span className="badge">{swap.ownRequest.status}</span></p>}
      {swap.owns && swap.requests.length > 0 && <section className="list">
        <h3>Requests</h3>
        {swap.requests.map((request) => <div className="registry-row" key={request._id}>
          <div><strong>{request.name}</strong><Trust score={request.trust} /><p className="prewrap">{request.message}</p></div>
          <div className="actions">
            <span className="badge">{request.status}</span>
            {open && request.status === 'pending' && <button className="btn sm" disabled={busy} onClick={() => {
              if (window.confirm(`Accept ${request.name}’s request and share the pickup details?`)) {
                act(() => api.put(`${path}/requests/${request._id}/accept`), 'Request accepted.')
              }
            }}>Accept request</button>}
          </div>
        </div>)}
      </section>}
      {swap.canRate && <form className="toolbar date-toolbar" onSubmit={(event) => {
        event.preventDefault()
        const score = Number(new FormData(event.currentTarget).get('score'))
        act(() => api.put(`${path}/rating`, { score }), 'Rating saved.')
      }}>
        <label>Rate the exchange
          <select name="score" required defaultValue=""><option value="" disabled>Choose a score</option>
            {[5, 4, 3, 2, 1].map((score) => <option key={score} value={score}>{score} / 5</option>)}
          </select>
        </label>
        <button className="btn ghost" disabled={busy}>Submit rating</button>
      </form>}
      <div className="actions">
        {open && !swap.owns && !swap.ownRequest && <button className="btn" disabled={busy} onClick={onRequest}>Request produce</button>}
        {open && swap.ownRequest && <button className="btn ghost" disabled={busy}
          onClick={() => act(() => api.delete(`${path}/requests/${swap.ownRequest._id}`), 'Request withdrawn.')}>Withdraw request</button>}
        {swap.canReview && !swap.owns && swap.status === 'pending' && <>
          <button className="btn ghost danger" disabled={busy} onClick={() => act(() => api.put(`${path}/review`, { status: 'rejected' }), 'Listing rejected.')}>Reject</button>
          <button className="btn" disabled={busy} onClick={() => act(() => api.put(`${path}/review`, { status: 'open' }), 'Listing approved.')}>Approve</button>
        </>}
        {swap.owns && ['pending', 'open', 'expired'].includes(swap.status) && <button className="btn ghost danger" disabled={busy} onClick={() => {
          if (window.confirm('Cancel this harvest listing?')) act(() => api.delete(path), 'Listing cancelled.')
        }}>Cancel listing</button>}
        {swap.owns && swap.status === 'accepted' && new Date(swap.pickupStartsAt) <= new Date() && <button className="btn" disabled={busy}
          onClick={() => act(() => api.put(`${path}/complete`), 'Exchange completed.')}>Mark complete</button>}
        {swap.confirmation === 'retry' && <button className="btn ghost" disabled={busy}
          onClick={() => act(() => api.post(`${path}/confirmation`), '')}>Retry confirmation emails</button>}
      </div>
    </article>
  )
}

export default function HarvestSwaps() {
  const [mine, setMine] = useState(false)
  const [composing, setComposing] = useState(false)
  const [requesting, setRequesting] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const swaps = useResource(`/harvest-swaps?mine=${mine}`)
  const gardens = useResource('/gardens')

  async function act(action, success) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { data } = await action()
      setNotice([success, confirmationMessages[data?.email]].filter(Boolean).join(' '))
      swaps.reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head"><h1>Harvest swaps</h1>
        <button className="btn" disabled={!gardens.data?.length} onClick={() => setComposing(true)}>List surplus harvest</button>
      </header>
      <div className="toolbar"><div className="seg">
        <button className={!mine ? 'on' : ''} aria-pressed={!mine} onClick={() => setMine(false)}>Marketplace</button>
        <button className={mine ? 'on' : ''} aria-pressed={mine} onClick={() => setMine(true)}>My listings &amp; requests</button>
      </div></div>
      {(swaps.error || gardens.error || error) && <p className="alert" role="alert">{swaps.error || gardens.error || error}</p>}
      {notice && <p className="alert ok" role="status">{notice}</p>}
      {!swaps.data && !swaps.error && <p className="muted">Loading listings…</p>}
      {swaps.data?.length === 0 && <div className="card empty">No harvest listings found.</div>}
      <div className="list">{swaps.data?.map((swap) => <SwapCard key={swap._id} swap={swap} busy={busy}
        act={act} onRequest={() => setRequesting(swap)} />)}</div>
      {composing && <ListingForm gardens={gardens.data ?? []} onClose={() => setComposing(false)} onSaved={() => {
        setComposing(false)
        setMine(true)
        setNotice('Listing submitted. A coordinator or administrator will review it.')
        swaps.reload()
      }} />}
      {requesting && <RequestForm listing={requesting} onClose={() => setRequesting(null)} onSaved={() => {
        setRequesting(null)
        setNotice('Request sent.')
        swaps.reload()
      }} />}
    </div>
  )
}
