const Garden = require('../models/Garden');
const WeatherForecast = require('../models/WeatherForecast');
const { dayMs } = require('./gardenTime');

const hour = 3600000;
const gardenFields = 'name latitude longitude';
const advice = {
  'Heavy rain': 'Skip scheduled watering and check that containers can drain.',
  'Heatwave': 'Water early and shade young seedlings during the hottest hours.',
  'Strong wind': 'Secure trellises and move loose containers or seedlings to shelter.',
};

function dailyForecast({ list, city }) {
  const offset = Number.isInteger(city?.timezone) && Math.abs(city.timezone) <= 14 * 3600 ? city.timezone : 0;
  const days = new Map();
  for (const period of Array.isArray(list) ? list : []) {
    if (![period?.dt, period?.main?.temp_min, period?.main?.temp_max].every(Number.isFinite)) continue;
    if (!Number.isFinite(new Date((period.dt + offset) * 1000).getTime())) continue;
    const date = new Date((period.dt + offset) * 1000).toISOString().slice(0, 10);
    const wind = Math.max(Number(period.wind?.speed) || 0, Number(period.wind?.gust) || 0) * 3.6;
    const rain = Number(period.rain?.['3h']) || 0;
    const conditions = String(period.weather?.[0]?.description ?? '').slice(0, 100);
    const rank = rain > 0 ? 2 : period.weather?.[0]?.main === 'Clouds' ? 1 : 0;
    const entry = days.get(date) ?? { date, low: Infinity, high: -Infinity, rain: 0, wind: 0, hazards: [], rank: -1 };
    entry.low = Math.min(entry.low, period.main.temp_min);
    entry.high = Math.max(entry.high, period.main.temp_max);
    entry.wind = Math.max(entry.wind, wind);
    entry.rain += rain;
    if (rank > entry.rank) Object.assign(entry, { rank, conditions });
    if (rain >= 10 && !entry.hazards.includes('Heavy rain')) entry.hazards.push('Heavy rain');
    if (wind >= 50 && !entry.hazards.includes('Strong wind')) entry.hazards.push('Strong wind');
    days.set(date, entry);
  }
  const forecast = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!forecast.length) throw new Error('OpenWeatherMap returned no usable forecast');
  for (const [index, day] of forecast.entries()) {
    if (day.high >= 35 && [forecast[index - 1], forecast[index + 1]].some((other) =>
      other?.high >= 35 && Math.abs(new Date(other.date) - new Date(day.date)) === dayMs)) day.hazards.push('Heatwave');
  }
  const today = new Date(Date.now() + offset * 1000).toISOString().slice(0, 10);
  return {
    timezoneOffset: offset,
    days: forecast.filter((day) => day.date >= today).slice(0, 5).map(({ rank, ...day }) => ({
      ...day, low: Math.round(day.low), high: Math.round(day.high), wind: Math.round(day.wind), rain: Math.round(day.rain * 10) / 10,
    })),
  };
}

async function weatherFor(garden) {
  const now = new Date();
  const freshSince = new Date(now - dayMs);
  const key = process.env.OPENWEATHER_API_KEY?.trim();
  const cached = await WeatherForecast.findById(garden._id).lean();
  if (!key || cached?.checkedAt > freshSince) return cached;
  let claimed;
  try {
    claimed = await WeatherForecast.findOneAndUpdate({
      _id: garden._id,
      $and: [
        { $or: [{ checkedAt: { $lte: freshSince } }, { checkedAt: { $exists: false } }] },
        { $or: [{ checkingUntil: { $lte: now } }, { checkingUntil: { $exists: false } }] },
      ],
    }, { $set: { checkingUntil: new Date(Number(now) + hour) } }, { upsert: true, returnDocument: 'after' });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return cached;
  }
  if (!claimed) return cached;
  const query = new URLSearchParams({ lat: garden.latitude, lon: garden.longitude, appid: key, units: 'metric' });
  try {
    const response = await fetch(`https://api.openweathermap.org/data/2.5/forecast?${query}`, { signal: AbortSignal.timeout(9000) });
    if (!response.ok) throw new Error(`OpenWeatherMap HTTP ${response.status}`);
    const forecast = dailyForecast(await response.json());
    return await WeatherForecast.findByIdAndUpdate(garden._id, {
      $set: { ...forecast, checkedAt: now }, $unset: { checkingUntil: '' },
    }, { returnDocument: 'after' }).lean();
  } catch {
    // Keep the latest successful forecast; the lease delays a retry if the provider is unavailable.
    return cached;
  }
}

function forecastView(record) {
  if (!record?.checkedAt) return { configured: Boolean(process.env.OPENWEATHER_API_KEY?.trim()), days: [] };
  const now = new Date();
  const today = new Date(Number(now) + record.timezoneOffset * 1000).toISOString().slice(0, 10);
  const days = record.days.filter((day) => day.date >= today).map(({ hazards, ...day }) => ({
    ...day, alerts: hazards.map((type) => ({ type, advice: advice[type] })),
  }));
  return { configured: true, checkedAt: record.checkedAt, stale: now - record.checkedAt >= dayMs, days };
}

function startWeatherChecks() {
  if (!process.env.OPENWEATHER_API_KEY?.trim()) return;
  let running = false;
  const check = async () => {
    if (running) return;
    running = true;
    try {
      for await (const garden of Garden.find({ status: 'approved' }).select(gardenFields).lean().cursor()) {
        await weatherFor(garden);
      }
    } catch {
      console.error('Daily garden forecast refresh failed');
    } finally {
      running = false;
    }
  };
  void check();
  setInterval(check, hour).unref();
}

module.exports = { weatherFor, forecastView, startWeatherChecks, gardenFields };
