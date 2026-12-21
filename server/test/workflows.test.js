const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { Types: { ObjectId } } = require('mongoose');
const Session = require('../src/models/Session');
const User = require('../src/models/User');
const Task = require('../src/models/TaskReminder');
const Booking = require('../src/models/PlotBooking');
const Garden = require('../src/models/Garden');
const Application = require('../src/models/CoordinatorApplication');
const AreaCoordinator = require('../src/models/AreaCoordinator');
const Seed = require('../src/models/Seed');
const Request = require('../src/models/SeedRequest');
const Swap = require('../src/models/HarvestSwap');
const Workshop = require('../src/models/Workshop');
const Question = require('../src/models/Question');
const calendar = require('../src/services/googleCalendar');
const { errorHandler } = require('../src/middleware/error');

const user = { _id: new ObjectId(), role: 'gardener', gardenMemberships: [] };
const garden = { _id: new ObjectId(), status: 'approved' };
const booking = { _id: new ObjectId(), gardener: user._id, garden: garden._id, status: 'approved',
  startsOn: new Date('2026-12-01'), endsOn: new Date('2026-12-12') };
const query = value => ({
  populate() { return this; }, session() { return this; }, sort() { return this; },
  select() { return this; }, limit() { return this; }, lean() { return this; },
  then(resolve) { resolve(value); },
});

let server;
test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/auth', require('../src/routes/authRoutes'));
  app.use('/garden', require('../src/routes/gardenRoutes'));
  for (const name of ['task', 'booking', 'seed', 'swap', 'workshop', 'question', 'harvest', 'coordinator']) app.use('/' + name, require('../src/routes/' + name + 'Routes'));
  app.use(errorHandler);
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
});
test.after(() => server.close());
test.beforeEach(t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-12T18:00:00Z') });
  t.mock.method(Session, 'findOne', () => query({ user: { toObject: () => user, ...user } }));
});

async function api(url, method = 'GET', body) {
  const response = await fetch('http://127.0.0.1:' + server.address().port + url, {
    method, body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Cookie: 'gp_session=' + 'a'.repeat(64) },
  });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}

test('a season ends at Dhaka midnight in the booking list and client forms', async t => {
  t.mock.method(Booking, 'find', () => query([booking]));
  const { data } = await api('/booking');
  assert.equal(data[0].active, false);
  const { dateInput } = await import('../../client/src/dates.js');
  assert.equal(dateInput(), '2026-12-13');
  assert.equal(dateInput(booking.endsOn), '2026-12-12');
});

test('expired tasks cannot be flagged or completed, current tasks remain due', async t => {
  const task = { booking, garden, nextDueAt: new Date('2026-12-08'), repeatDays: 1, save: async () => {} };
  t.mock.method(Task, 'find', () => query([task, { ...task, booking: { ...booking, endsOn: new Date('2026-12-13') } }]));
  t.mock.method(Booking, 'find', () => query([]));
  t.mock.method(Task, 'findOne', () => query(task));
  const { data } = await api('/task');
  assert.deepEqual(data.tasks.map(row => [row.status, row.flagged]), [['ended', false], ['due', true]]);
  assert.equal((await api('/task/123/complete', 'PUT')).status, 409);
});

test('cancelling or releasing a booked plot resyncs the gardener calendar after saving', async t => {
  const record = { ...booking, endsOn: new Date('2026-12-15'), save: t.mock.fn() };
  t.mock.method(Booking.db, 'transaction', callback => callback({}));
  t.mock.method(Booking, 'findById', () => query(record));
  t.mock.method(Garden, 'findOneAndUpdate', () => query(garden));
  const sync = t.mock.method(calendar, 'syncCalendar', async () => {
    assert.ok(record.save.mock.callCount() > 0);
    return 'synced';
  });
  assert.equal((await api('/booking/123/cancel', 'PATCH')).status, 200);
  assert.equal(record.status, 'cancelled');
  assert.deepEqual(sync.mock.calls.map(call => call.arguments), [[user._id]]);
  record.status = 'waitlisted';
  assert.equal((await api('/booking/123/cancel', 'PATCH')).status, 200);
  assert.equal(sync.mock.callCount(), 1);
  record.status = 'approved';
  record.gardener = new ObjectId();
  record.startsOn = new Date('2026-10-01');
  record.releaseAfter = new Date('2026-12-10');
  assert.equal((await api('/booking/123/release', 'PATCH')).status, 403);
  user.role = 'admin';
  t.after(() => { user.role = 'gardener'; });
  assert.equal((await api('/booking/123/release', 'PATCH')).status, 200);
  assert.equal(record.status, 'released');
  assert.deepEqual(sync.mock.calls[1].arguments, [record.gardener]);
});

test('loan units cannot change while requests are outstanding', async t => {
  const seed = { _id: new ObjectId(), owner: user, unit: 'gram', save: t.mock.fn() };
  t.mock.method(Seed.db, 'transaction', callback => callback({}));
  t.mock.method(Seed, 'findById', () => query(seed));
  t.mock.method(Request, 'exists', () => query({ _id: new ObjectId() }));
  assert.equal((await api('/seed/123', 'PUT', { unit: 'packet' })).status, 409);
  assert.equal(seed.save.mock.callCount(), 0);
  assert.equal((await api('/seed/123', 'PUT', { growingNotes: 'Keep dry' })).status, 200);
});

test('expired produce offers and requests no longer appear open or pending', async t => {
  t.mock.method(Garden, 'distinct', async () => [garden._id]);
  t.mock.method(Swap, 'aggregate', async () => []);
  t.mock.method(Swap, 'find', () => query([{ garden, owner: user, status: 'open', photos: [],
    pickupEndsAt: new Date('2026-12-12'), requests: [{ _id: new ObjectId(), requester: { _id: new ObjectId() } }] }]));
  const { data } = await api('/swap');
  assert.equal(data[0].status, 'expired');
  assert.equal(data[0].requests[0].status, 'closed');
});

test('profile updates only change personal fields on the signed-in account', async t => {
  const account = { ...user, email: 'owner@example.org', address: 'Old road', password: 'private' };
  t.mock.method(User, 'findOneAndUpdate', (filter, update, options) => {
    assert.equal(filter._id, user._id);
    assert.equal(options.runValidators, true);
    assert.deepEqual(update.$set, { name: 'Alice', area: 'Banani', address: '12 Lake Road' });
    return query({ toObject: () => ({ ...account, ...update.$set }) });
  });
  const result = await api('/auth/profile', 'PATCH', {
    _id: new ObjectId(), role: 'admin', password: 'new password', suspended: true,
    name: ' Alice ', area: 'Banani', address: ' 12 Lake Road ',
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.user.address, '12 Lake Road');
  assert.equal(result.data.user.email, account.email);
  assert.equal(result.data.user.role, 'gardener');
  assert.equal(result.data.user.password, undefined);
});

test('profile rejects invalid fields and requests without a session', async () => {
  for (const changes of [{ name: ' ' }, { address: 'x'.repeat(251) }, { area: {} }, { role: 'admin' }]) {
    assert.equal((await api('/auth/profile', 'PATCH', changes)).status, 400);
  }
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/auth/profile', { method: 'PATCH' });
  assert.equal(response.status, 401);
});

test('email changes require the current password and handle duplicate addresses', async t => {
  t.mock.method(User, 'findById', () => query({ matchPassword: async value => value === 'correct' }));
  t.mock.method(User, 'findOneAndUpdate', (_, update) => {
    if (update.$set.email === 'taken@example.org') throw Object.assign(new Error(), { code: 11000 });
    return query({ toObject: () => ({ ...user, ...update.$set }) });
  });
  const change = (currentPassword, email = 'Next@Example.org') => api('/auth/profile', 'PATCH', { email, currentPassword });
  assert.equal((await change()).status, 403);
  assert.equal((await change('wrong')).status, 403);
  assert.equal((await change('correct', 'taken@example.org')).status, 409);
  assert.equal((await change('correct')).data.user.email, 'next@example.org');
});

test('garden requests require an address and name and use the signed-in applicant', async t => {
  t.mock.method(Application, 'create', async fields => {
    const application = new Application(fields);
    await application.validate();
    return application;
  });
  const form = { requestNewGarden: true, gardenName: 'Rooftop', gardenAddress: '45 Lake Road',
    area: 'Banani', note: 'I own this garden', proofUrl: 'https://example.org/proof',
    applicant: new ObjectId(), status: 'approved' };
  for (const key of ['gardenAddress', 'gardenName']) {
    assert.equal((await api('/coordinator', 'POST', { ...form, [key]: '  ' })).status, 400);
  }
  const { status, data } = await api('/coordinator', 'POST', form);
  assert.equal(status, 201);
  assert.equal(data.status, 'pending');
  assert.equal(data.applicant, String(user._id));
  assert.equal(data.gardenAddress, form.gardenAddress);
  assert.equal(data.gardenName, form.gardenName);
  assert.equal((await api('/coordinator', 'POST', { area: form.area, note: form.note, proofUrl: form.proofUrl })).status, 201);
});

test('only coordinators assigned to the garden area can register as non-admins', async t => {
  const submit = area => api('/garden', 'POST', { garden: JSON.stringify({
    name: 'Rooftop', area, address: '45 Lake Road', type: 'Roof', totalArea: 20,
    latitude: 23, longitude: 90, waterSource: 'Tap', rules: 'Keep clean', contactEmail: 'owner@example.org',
    plots: [{ number: 1, size: 10, available: true, sunlight: 'full sun' }], status: 'approved',
  }) });
  t.mock.method(Garden, 'create', async fields => new Garden(fields));
  assert.equal((await submit('Banani')).status, 403);
  t.after(() => { user.role = 'gardener'; });
  user.role = 'coordinator';
  t.mock.method(AreaCoordinator, 'find', () => query([{ area: 'Banani' }]));
  assert.equal((await submit('Gulshan')).status, 403);
  const result = await submit('Banani');
  assert.equal(result.status, 201);
  assert.equal(result.data.status, 'pending');
});

test('gardeners cannot review coordinator applications or manage bookings', async () => {
  assert.equal((await api('/coordinator/123', 'PATCH', { status: 'approved' })).status, 403);
  assert.equal((await api('/booking?manage=true')).status, 403);
  assert.equal((await api('/task/flags')).status, 403);
});

test('only the asker can accept an answer', async t => {
  t.mock.method(Question, 'findById', () => query({ author: new ObjectId() }));
  assert.equal((await api('/question/123/answers/' + new ObjectId() + '/accepted', 'PUT')).status, 403);
});

test('a nonmember cannot take a workshop seat', async t => {
  t.mock.method(Workshop, 'findById', () => query({ garden, startsAt: new Date('2026-12-15') }));
  assert.equal((await api('/workshop/123/registration', 'PUT')).status, 403);
});

test('harvest entry rejects fractional item counts and impossible dates', async () => {
  const body = { crop: 'Tomato', season: 'Winter', unit: 'count', quality: 'good' };
  for (const [date, quantity] of [['2026-12-01', 1.2], ['2026-02-29', 1]]) {
    assert.equal((await api('/harvest', 'POST', { ...body, date, quantity })).status, 400);
  }
});
