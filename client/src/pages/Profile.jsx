import { useState } from 'react'
import api, { errMsg } from '../api'
import { useAuth } from '../auth.jsx'

const fields = [
  { key: 'name', label: 'Full name', autoComplete: 'name', maxLength: 120, required: true },
  { key: 'email', label: 'Email', autoComplete: 'email', type: 'email', maxLength: 254, required: true },
  { key: 'area', label: 'Neighborhood or area', autoComplete: 'address-level2', maxLength: 120 },
  { key: 'address', label: 'Street address', autoComplete: 'address-line1', maxLength: 250 },
]

export default function Profile() {
  const { user, setUser } = useAuth()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const changingEmail = draft && draft.email.trim().toLowerCase() !== user.email

  function edit() {
    setSaved(false)
    setDraft(Object.fromEntries(fields.map(({ key }) => [key, user[key] ?? ''])))
  }

  async function save(event) {
    event.preventDefault()
    const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== (user[key] ?? '')))
    if (changingEmail) changes.currentPassword = event.currentTarget.elements.currentPassword.value
    setBusy(true)
    setError('')
    try {
      const { data } = await api.patch('/auth/profile', changes)
      setUser(current => current?._id === data.user._id ? data.user : current)
      setDraft(null)
      setSaved(true)
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page profile">
      <h1>My profile</h1>
      <section className="card">
        <div className="profile-summary">
          <span className="avatar" aria-hidden="true">{user.name[0]?.toUpperCase()}</span>
          <div>
            <h2>{user.name}</h2>
            <p>{user.role[0].toUpperCase() + user.role.slice(1)}</p>
            {!!user.coordinatorAreas?.length && <p>Approved areas · {user.coordinatorAreas.join(', ')}</p>}
          </div>
        </div>
        {draft ? (
          <form className="pad form-grid" onSubmit={save}>
            {fields.map(({ key, label, ...attrs }) => (
              <label key={key}>{label}
                <input {...attrs} name={key} disabled={busy} value={draft[key]}
                  onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
              </label>
            ))}
            {changingEmail && <label className="span-2">Current password to confirm your new sign-in email
              <input name="currentPassword" type="password" autoComplete="current-password" required disabled={busy} />
            </label>}
            {error && <div className="alert span-2" role="alert">{error}</div>}
            <div className="actions span-2">
              <button className="btn" disabled={busy || fields.every(({ key }) => draft[key] === (user[key] ?? ''))}>
                {busy ? 'Saving…' : 'Save changes'}
              </button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => { setDraft(null); setError('') }}>Cancel</button>
            </div>
          </form>
        ) : (
          <div className="pad">
            {saved && <p role="status">Profile updated.</p>}
            <dl className="form-grid">
              {fields.map(({ key, label }) => <div key={key}>
                <dt className="small muted">{label}</dt>
                <dd>{user[key] || 'Not provided'}</dd>
              </div>)}
            </dl>
            <button className="btn" onClick={edit}>Edit profile</button>
          </div>
        )}
      </section>
    </div>
  )
}
