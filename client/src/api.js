import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export const errMsg = (err) => err.response?.data?.message || err.message || 'Something went wrong'
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')

export default api
