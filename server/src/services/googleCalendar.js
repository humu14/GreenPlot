const { createCipheriv, createDecipheriv, createHash, randomBytes } = require('node:crypto');
const { CalendarConnection, CalendarOAuthState } = require('../models/CalendarConnection');
const TaskReminder = require('../models/TaskReminder');
const Workshop = require('../models/Workshop');
const { HttpError } = require('../middleware/error');
const { bookingEnd, timeZone } = require('./gardenTime');

const accountUrl = 'https://accounts.google.com/o/oauth2/v2/auth';
const tokenUrl = 'https://oauth2.googleapis.com/token';
const eventsUrl = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const scope = 'https://www.googleapis.com/auth/calendar.events.owned';
const hash = (value) => createHash('sha256').update(value).digest('hex');

function config() {
  const { GOOGLE_CALENDAR_CLIENT_ID: id, GOOGLE_CALENDAR_CLIENT_SECRET: secret, GOOGLE_CALENDAR_TOKEN_KEY: key } = process.env;
  if (!id || !secret || !/^[a-f\d]{64}$/i.test(key ?? '')) return null;
  const redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI
    || new URL('/api/google-calendar/callback', process.env.CLIENT_URL || 'http://localhost:5173').href;
  return { id, secret, key: Buffer.from(key, 'hex'), redirectUri };
}

function seal(token, key, user) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(String(user)));
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
}

function unseal(token, key, user) {
  const data = Buffer.from(token, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(String(user)));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8');
}

async function authorize(user) {
  const settings = config();
  if (!settings) throw new HttpError(503, 'Google Calendar has not been configured');
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  await CalendarOAuthState.create({ _id: hash(state), user, verifier, expiresAt: new Date(Date.now() + 600000) });
  return `${accountUrl}?${new URLSearchParams({
    client_id: settings.id, redirect_uri: settings.redirectUri, scope, state, response_type: 'code',
    access_type: 'offline', prompt: 'consent', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  })}`;
}

async function requestToken(settings, parameters) {
  const response = await fetch(tokenUrl, {
    method: 'POST', signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ client_id: settings.id, client_secret: settings.secret, ...parameters }),
  });
  if (!response.ok) throw new Error(`Google OAuth HTTP ${response.status}`);
  return response.json();
}

async function connect(user, { code, state }) {
  const settings = config();
  if (!settings || typeof state !== 'string' || !/^[\w-]{43}$/.test(state)) throw new Error('Invalid Google Calendar authorization');
  const savedState = await CalendarOAuthState.findOneAndDelete({ _id: hash(state), user, expiresAt: { $gt: new Date() } });
  if (!savedState || typeof code !== 'string' || !code || code.length > 2048) throw new Error('Google Calendar authorization expired or was declined');
  const tokens = await requestToken(settings, {
    grant_type: 'authorization_code', code, redirect_uri: settings.redirectUri, code_verifier: savedState.verifier,
  });
  if (!tokens.refresh_token || !tokens.scope?.split(' ').includes(scope)) throw new Error('Google Calendar permission was not granted');
  await CalendarConnection.updateOne({ _id: user }, {
    $set: { encryptedToken: seal(tokens.refresh_token, settings.key, user) },
  }, { upsert: true });
}

async function calendarRequest(token, suffix, method = 'GET', data) {
  const response = await fetch(eventsUrl + suffix, {
    method, signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${token}`, ...(data && { 'Content-Type': 'application/json' }) },
    body: data && JSON.stringify(data),
  });
  return response;
}

const eventTime = (date) => ({ dateTime: date.toISOString(), timeZone });

async function desiredEvents(user, now) {
  const [tasks, workshops] = await Promise.all([
    TaskReminder.find({ gardener: user, cancelledAt: null }).populate('booking garden', 'status endsOn plotNumber name').lean(),
    Workshop.find({ endsAt: { $gt: now }, registrations: { $elemMatch: { member: user, status: 'confirmed' } } })
      .populate('garden', 'status').lean(),
  ]);
  const events = [];
  for (const task of tasks) {
    if (task.booking?.status !== 'approved' || task.garden?.status !== 'approved') continue;
    const until = bookingEnd(task.booking);
    if (until <= now || task.startsAt > until) continue;
    events.push({
      id: hash(`greenplot/task/${task._id}`),
      summary: task.title,
      location: `${task.garden.name}, Plot ${task.booking.plotNumber}`,
      start: eventTime(task.startsAt),
      end: eventTime(new Date(Number(task.startsAt) + 30 * 60000)),
      recurrence: [`RRULE:FREQ=DAILY;INTERVAL=${task.repeatDays};UNTIL=${until.toISOString().replace(/[-:]|\.\d{3}/g, '')}`],
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: task.reminderMinutes }] },
    });
  }
  for (const workshop of workshops) {
    if (workshop.garden?.status !== 'approved') continue;
    const registration = workshop.registrations.find((item) => item.member.equals(user) && item.status === 'confirmed');
    events.push({
      id: hash(`greenplot/workshop/${registration._id}`),
      summary: workshop.title, description: workshop.description, location: workshop.location,
      start: eventTime(workshop.startsAt), end: eventTime(workshop.endsAt),
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 30 }] },
    });
  }
  return events;
}

async function listCalendarEvents(token, user) {
  const events = [];
  let pageToken;
  do {
    const query = new URLSearchParams({ privateExtendedProperty: `greenplotUser=${user}`, maxResults: '250' });
    if (pageToken) query.set('pageToken', pageToken);
    const response = await calendarRequest(token, `?${query}`);
    if (!response.ok) throw new Error(`Google Calendar list HTTP ${response.status}`);
    const page = await response.json();
    events.push(...page.items);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return new Map(events.map((event) => [event.id, event]));
}

async function synchronize(user) {
  const settings = config();
  if (!settings) return 'unconfigured';
  const connection = await CalendarConnection.findById(user).select('+encryptedToken').lean();
  if (!connection) return 'disconnected';
  const { access_token: token } = await requestToken(settings, {
    grant_type: 'refresh_token', refresh_token: unseal(connection.encryptedToken, settings.key, user),
  });
  if (!token) throw new Error('Google Calendar access token was missing');
  const now = new Date();
  const [desired, existing] = await Promise.all([desiredEvents(user, now), listCalendarEvents(token, user)]);
  for (const event of desired) {
    const { id, ...details } = event;
    const revision = hash(JSON.stringify(details));
    const current = existing.get(id);
    existing.delete(id);
    if (current?.extendedProperties?.private?.revision === revision) continue;
    const body = { ...details, extendedProperties: { private: { revision, greenplotUser: String(user) } } };
    let response;
    if (!current) response = await calendarRequest(token, '', 'POST', { id, ...body });
    if (current || response.status === 409) response = await calendarRequest(token, `/${id}`, 'PATCH', { ...body, status: 'confirmed' });
    if (!response.ok) throw new Error(`Google Calendar save HTTP ${response.status}`);
  }
  for (const [id, event] of existing) {
    if (!event.recurrence?.length && new Date(event.end?.dateTime) <= now) continue;
    if (!/^[a-f\d]{64}$/.test(id)) continue;
    const response = await calendarRequest(token, `/${id}`, 'DELETE');
    if (!response.ok && ![404, 410].includes(response.status)) throw new Error(`Google Calendar delete HTTP ${response.status}`);
  }
  return 'synced';
}

const pending = new Map();

async function syncCalendar(user) {
  const key = String(user);
  // Serialize syncs for this account and read the latest registration and task state inside each run.
  const next = (pending.get(key) ?? Promise.resolve()).then(() => synchronize(user)).catch(() => 'retry');
  pending.set(key, next);
  const status = await next;
  if (pending.get(key) === next) pending.delete(key);
  return status;
}

module.exports = { configured: () => Boolean(config()), authorize, connect, syncCalendar };
