import { useEffect, useState } from 'react'
import api, { errMsg } from './api'

export function useResource(path) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!path) return
    const request = new AbortController()
    api.get(path, { signal: request.signal })
      .then(({ data }) => { if (!request.signal.aborted) setResult({ path, data }) })
      .catch((error) => { if (!request.signal.aborted) setResult({ path, error: errMsg(error) }) })
    return () => request.abort()
  }, [path, revision])

  return {
    data: result?.path === path ? result?.data : undefined,
    error: result?.path === path ? result?.error : undefined,
    reload: () => setRevision((value) => value + 1),
  }
}
