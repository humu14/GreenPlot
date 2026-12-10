import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import api, { errMsg, fmtDate } from '../api.js'
import { useAuth } from '../auth.jsx'
import Modal from '../components/Modal.jsx'
import { useResource } from '../useResource.js'

function Tags({ question }) {
  return (
    <div className="garden-card-links">
      {[...new Set([question.cropTag, question.problemTag])].map((tag) => (
        <Link key={tag} className="chip" to={`/questions?${new URLSearchParams({ tag })}`}>{tag}</Link>
      ))}
    </div>
  )
}

function QuestionForm({ onClose }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function post(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const { data: question } = await api.post('/questions', data)
      navigate(`/questions/${question._id}`)
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Ask a question" onClose={onClose}>
      {error && <div className="alert" role="alert">{error}</div>}
      <form className="form-grid" onSubmit={post}>
        <label className="span-2">Title<input name="title" required maxLength={160} /></label>
        <label className="span-2">Description<textarea name="description" required maxLength={5000} rows={5} /></label>
        <label>Crop tag<input name="cropTag" required maxLength={60} /></label>
        <label>Problem tag<input name="problemTag" required maxLength={60} /></label>
        <div className="actions span-2"><button className="btn" disabled={busy}>{busy ? 'Posting…' : 'Post question'}</button></div>
      </form>
    </Modal>
  )
}

export default function CommunityQuestions() {
  const [query, setQuery] = useSearchParams()
  const [composing, setComposing] = useState(false)
  const { data, error } = useResource(`/questions?${query}`)
  const page = Number(query.get('page') ?? 1)

  function search(event) {
    event.preventDefault()
    const filters = new URLSearchParams()
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (value.trim()) filters.set(key, value.trim())
    }
    setQuery(filters)
  }

  function pageTo(value) {
    const next = new URLSearchParams(query)
    next.set('page', value)
    setQuery(next)
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Community Q&amp;A</h1>
        <button className="btn" onClick={() => setComposing(true)}>Ask a question</button>
      </header>
      <form className="toolbar date-toolbar" key={query.toString()} onSubmit={search}>
        <label className="grow">Search questions
          <input type="search" name="search" defaultValue={query.get('search') ?? ''} maxLength={160} />
        </label>
        <label>Filter by tag
          <input name="tag" defaultValue={query.get('tag') ?? ''} maxLength={60} />
        </label>
        <button className="btn">Search</button>
        {query.size > 0 && <Link className="btn ghost" to="/questions">Reset filters</Link>}
      </form>
      {error && <div className="alert" role="alert">{error}</div>}
      {!data && !error && <p className="muted">Loading questions…</p>}
      {data?.questions.length === 0 && <div className="card empty">No questions found.</div>}
      <div className="list">{data?.questions.map((question) => (
        <article className="card req" key={question._id}>
          <div className="req-main">
            <h2><Link to={{ pathname: `/questions/${question._id}`, search: query.toString() }}>{question.title}</Link></h2>
            <p className="muted small">{question.author?.name ?? 'Former member'} · {fmtDate(question.createdAt)}</p>
            <Tags question={question} />
          </div>
          <div className="req-side">
            <span>{question.answerCount} {question.answerCount === 1 ? 'answer' : 'answers'}</span>
            {question.acceptedAnswer && <span className="badge approved">Answered</span>}
          </div>
        </article>
      ))}</div>
      {data && (page > 1 || data.hasMore) && <nav className="actions module-form" aria-label="Question pages">
        <button className="btn ghost" disabled={page <= 1} onClick={() => pageTo(page - 1)}>Previous</button>
        <button className="btn ghost" disabled={!data.hasMore} onClick={() => pageTo(page + 1)}>Next</button>
      </nav>}
      {composing && <QuestionForm onClose={() => setComposing(false)} />}
    </div>
  )
}

export function QuestionDetail() {
  const { id } = useParams()
  const [query] = useSearchParams()
  const { user } = useAuth()
  const { data: question, error: loadError, reload } = useResource(`/questions/${id}`)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function update(action, onSuccess) {
    setBusy(true)
    setError('')
    try {
      await action()
      onSuccess?.()
      reload()
    } catch (error) {
      setError(errMsg(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <Link className="back" to={{ pathname: '/questions', search: query.toString() }}>← Community Q&amp;A</Link>
      {(loadError || error) && <div className="alert" role="alert">{loadError || error}</div>}
      {!question && !loadError && <p className="muted">Loading question…</p>}
      {question && <>
        <article className="card pad">
          <h1>{question.title}</h1>
          <p className="muted small">{question.author?.name ?? 'Former member'} · {fmtDate(question.createdAt)}</p>
          <p className="entry-note">{question.description}</p>
          <Tags question={question} />
        </article>
        <section className="list module-form">
          <h2>Answers ({question.answers.length})</h2>
          {question.answers.length === 0 && <p className="muted">Be the first to answer.</p>}
          {question.answers.map((answer) => {
            const path = `/questions/${id}/answers/${answer._id}`
            return (
              <article className="card pad" key={answer._id}>
                <div className="entry-head">
                  <strong>{answer.author?.name ?? 'Former member'}</strong>
                  {answer.accepted && <span className="badge approved">Accepted answer</span>}
                </div>
                <p className="entry-note">{answer.text}</p>
                <div className="entry-head">
                  <span className="muted small">{answer.voteCount} {answer.voteCount === 1 ? 'upvote' : 'upvotes'}</span>
                  <div className="actions">
                    {answer.author?._id !== user._id && <button className="btn ghost sm" aria-pressed={answer.upvoted} disabled={busy}
                      onClick={() => update(() => answer.upvoted ? api.delete(`${path}/upvote`) : api.put(`${path}/upvote`))}>
                      {answer.upvoted ? 'Remove upvote' : 'Upvote'}
                    </button>}
                    {question.author?._id === user._id && !answer.accepted && <button className="btn ghost sm" disabled={busy}
                      onClick={() => update(() => api.put(`${path}/accepted`))}>Accept answer</button>}
                  </div>
                </div>
              </article>
            )
          })}
        </section>
        <form className="card pad list module-form" onSubmit={(event) => {
          event.preventDefault()
          update(() => api.post(`/questions/${id}/answers`, { text }), () => setText(''))
        }}>
          <label>Your answer
            <textarea value={text} onChange={(event) => setText(event.target.value)} rows={4} required maxLength={5000} />
          </label>
          <div className="actions"><button className="btn" disabled={busy || !text.trim()}>Post answer</button></div>
        </form>
      </>}
    </div>
  )
}
