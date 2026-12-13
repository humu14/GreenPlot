import { dateInput } from './dates.js'
import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export const errMsg = (err) => err.response?.data?.message || err.message || 'Something went wrong'
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const toInputDate = (d) => (d ? dateInput(new Date(d)) : '')

export default api
