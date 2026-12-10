import { Link } from 'react-router-dom'
import { calendarDate } from '../dates.js'
import { useResource } from '../useResource.js'

export default function WeatherAlerts() {
  const { data, error } = useResource('/weather/alerts')
  return (
    <div className="page">
      <header className="page-head"><h1>Garden weather alerts</h1><Link className="btn ghost" to="/gardens">Browse gardens</Link></header>
      {error && <p className="alert" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading weather alerts…</p>}
      {data?.alerts.length === 0 && <div className="card empty">
        {data.configured ? 'There are no weather alerts for your gardens.' : 'Weather alerts are unavailable until OpenWeatherMap is configured.'}
      </div>}
      <div className="list">{data?.alerts.map((alert) => <article className="card req" key={`${alert.garden}/${alert.date}/${alert.type}`}>
        <div className="req-main">
          <h2>{alert.type}</h2>
          <p><Link to={`/gardens/${alert.garden}#forecast`}>{alert.gardenName}</Link> · {calendarDate(alert.date)}</p>
          <p>{alert.advice}</p>
        </div>
      </article>)}</div>
    </div>
  )
}
