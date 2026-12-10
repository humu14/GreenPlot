import { calendarDate } from '../dates.js'
import { useResource } from '../useResource.js'

export default function GardenForecast({ id }) {
  const { data, error, reload } = useResource(`/weather/gardens/${id}`)
  return (
    <section id="forecast" className="module-form list">
      <h2>Five-day forecast</h2>
      {error && <p className="alert" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading forecast…</p>}
      {data?.days.length === 0 && <p className="muted">{data.configured ? 'Forecast unavailable. Check again later.' : 'Forecasts are unavailable until OpenWeatherMap is configured.'}</p>}
      {(error || (data?.configured && data.days.length === 0)) && <div><button type="button" className="btn ghost sm" onClick={reload}>Check again</button></div>}
      {data?.stale && data.days.length > 0 && <p className="muted">Showing the last available forecast.</p>}
      {data?.days.length > 0 && <div className="grid">{data.days.map((day) => <article className="card pad" key={day.date}>
        <h3>{calendarDate(day.date)}</h3>
        <p>{day.low}–{day.high} °C · {day.conditions || 'Conditions unavailable'}</p>
        <p className="muted small">Rain {day.rain} mm · Wind up to {day.wind} km/h</p>
        {day.alerts.map((alert) => <p key={alert.type}><strong>{alert.type}</strong> {alert.advice}</p>)}
      </article>)}</div>}
      {data?.checkedAt && <p className="small muted">Forecast by <a href="https://openweathermap.org/" target="_blank" rel="noreferrer">OpenWeatherMap</a></p>}
    </section>
  )
}
