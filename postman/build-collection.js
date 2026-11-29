// Generates GreenPlot.postman_collection.json:  node postman/build-collection.js
const fs = require('fs');
const path = require('path');

const out = path.join(__dirname, 'GreenPlot.postman_collection.json');
const H_JSON = { key: 'Content-Type', value: 'application/json' };
const save = (pairs) => ({
  listen: 'test',
  script: {
    type: 'text/javascript',
    exec: [
      "pm.test('status 2xx', () => pm.expect(pm.response.code).to.be.within(200, 299));",
      'const b = pm.response.json();',
      ...pairs.map(([k, expr]) => `if (${expr}) pm.collectionVariables.set('${k}', ${expr});`),
    ],
  },
});
const url = (p, query = []) => ({
  raw: `{{baseUrl}}${p}${query.length ? '?' + query.map((q) => `${q.key}=${q.value}`).join('&') : ''}`,
  host: ['{{baseUrl}}'],
  path: p.split('/').filter(Boolean),
  ...(query.length && { query }),
});
const req = (name, method, p, { body, form, query, tests, desc } = {}) => ({
  name,
  ...(tests && { event: [tests] }),
  request: {
    method,
    auth: { type: 'noauth' },
    header: body ? [H_JSON] : [],
    ...(body && { body: { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } }),
    ...(form && { body: { mode: 'formdata', formdata: form } }),
    url: url(p, query),
    ...(desc && { description: desc }),
  },
});
const text = (key, value) => ({ key, value, type: 'text' });
const file = (key) => ({ key, type: 'file', src: [], description: 'Pick an image (jpg, png, webp, gif; max 5 MB)' });

const collection = {
  info: {
    name: 'GreenPlot API - Humaira Ayesha (23301683)',
    description:
      'CSE471 Assignment 03. Express + MongoDB backend on port 1683.\n' +
      'No token needed. Run the "0. Auth" folder first: it saves {{userId}} (owner) and {{userId2}} (second gardener).\n' +
      'Feature 01: Crop Journal. Feature 02: Seed Library.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://127.0.0.1:1683/api' },
    ...['userId', 'userId2', 'journalId', 'entryId', 'seedId', 'requestId'].map((key) => ({ key, value: '' })),
  ],
  item: [
    {
      name: '0. Auth',
      item: [
        req('Register gardener (owner)', 'POST', '/auth/register', {
          body: { name: 'Humaira Ayesha', email: 'humaira@greenplot.test', password: 'garden123', area: 'Mohakhali, Dhaka' },
          tests: save([['userId', 'b.user && b.user._id']]),
          desc: 'Creates a gardener account and returns the user; its _id is saved as {{userId}}. Returns 409 if the email exists; use Login then.',
        }),
        req('Login gardener (owner)', 'POST', '/auth/login', {
          body: { email: 'humaira@greenplot.test', password: 'garden123' },
          tests: save([['userId', 'b.user && b.user._id']]),
        }),
        req('Register second gardener (borrower)', 'POST', '/auth/register', {
          body: { name: 'Second Gardener', email: 'gardener2@greenplot.test', password: 'garden123', area: 'Banani, Dhaka' },
          tests: save([['userId2', 'b.user && b.user._id']]),
        }),
        req('Login second gardener', 'POST', '/auth/login', {
          body: { email: 'gardener2@greenplot.test', password: 'garden123' },
          tests: save([['userId2', 'b.user && b.user._id']]),
        }),
      ],
    },
    {
      name: 'Feature 01 - Crop Journal',
      item: [
        req('Create crop journal', 'POST', '/journals', {
          body: {
            owner: '{{userId}}',
            cropType: 'Tomato',
            variety: 'Roma',
            sowingDate: '2026-09-20',
            seedSource: 'GreenPlot seed library',
            garden: 'Banani Rooftop Garden',
            plot: 'P-3',
            visibility: 'garden',
          },
          tests: save([['journalId', 'b._id']]),
          desc: 'JSON body, or multipart form-data with an optional "coverPhoto" file.',
        }),
        req('List my crop journals', 'GET', '/journals', { query: [{ key: 'owner', value: '{{userId}}' }] }),
        req('List garden journals (filter)', 'GET', '/journals', {
          query: [
            { key: 'garden', value: 'Banani Rooftop Garden' },
            { key: 'cropType', value: 'Tomato' },
            { key: 'status', value: 'active' },
          ],
        }),
        req('Get crop journal by id', 'GET', '/journals/{{journalId}}'),
        req('Update crop journal', 'PUT', '/journals/{{journalId}}', { body: { variety: 'Roma VF', plot: 'P-5', status: 'active' } }),
        req('Add journal entry (with photos)', 'POST', '/journals/{{journalId}}/entries', {
          form: [text('date', '2026-10-15'), text('note', 'Transplanted to grow bags. Watering every morning.'), text('stage', 'seedling'), file('photos')],
          tests: save([['entryId', 'b._id']]),
          desc: 'multipart/form-data. "photos" can be repeated up to 5 times.',
        }),
        req('Update journal entry', 'PUT', '/journals/{{journalId}}/entries/{{entryId}}', {
          form: [text('note', 'Transplanted; first true leaves visible.'), text('stage', 'vegetative')],
        }),
        req('Delete journal entry', 'DELETE', '/journals/{{journalId}}/entries/{{entryId}}'),
        req('Delete crop journal', 'DELETE', '/journals/{{journalId}}'),
      ],
    },
    {
      name: 'Feature 02 - Seed Library',
      item: [
        req('List seeds to share', 'POST', '/seeds', {
          body: { owner: '{{userId}}', cropType: 'Chili', variety: 'Bombay Morich', quantity: 10, unit: 'packet', harvestYear: 2026, growingNotes: 'Full sun, water sparingly.' },
          tests: save([['seedId', 'b._id']]),
        }),
        req('Browse seed library (search + filter)', 'GET', '/seeds', {
          query: [
            { key: 'search', value: 'morich' },
            { key: 'cropType', value: 'Chili' },
            { key: 'availableOnly', value: 'true' },
          ],
        }),
        req('Crop types for filter', 'GET', '/seeds/crop-types'),
        req('Get seed by id', 'GET', '/seeds/{{seedId}}'),
        req('Update seed listing', 'PUT', '/seeds/{{seedId}}', { body: { quantity: 12, growingNotes: 'Full sun. Germinates in 7-10 days.' } }),
        req('Request seed packets (borrower)', 'POST', '/seeds/{{seedId}}/requests', {
          body: { borrower: '{{userId2}}', quantity: 2, message: 'For my rooftop pots this winter' },
          tests: save([['requestId', 'b._id']]),
        }),
        req('Incoming requests (owner)', 'GET', '/seed-requests', {
          query: [
            { key: 'owner', value: '{{userId}}' },
            { key: 'status', value: 'pending' },
          ],
        }),
        req('My borrow requests (borrower)', 'GET', '/seed-requests', { query: [{ key: 'borrower', value: '{{userId2}}' }] }),
        req('Approve request (owner)', 'PATCH', '/seed-requests/{{requestId}}/approve'),
        req('Decline request (owner)', 'PATCH', '/seed-requests/{{requestId}}/decline', {
          desc: 'Only works on a pending request. To test it, send a new request and decline it instead of approving.',
        }),
        req('Cancel request (borrower)', 'PATCH', '/seed-requests/{{requestId}}/cancel', { desc: 'Only works on a pending request.' }),
        req('Mark seeds returned (borrower)', 'PATCH', '/seed-requests/{{requestId}}/return', { body: { returnedQuantity: 2 } }),
        req('Seed borrowing history', 'GET', '/seeds/{{seedId}}/history'),
        req('Delete seed listing', 'DELETE', '/seeds/{{seedId}}'),
      ],
    },
  ],
};

fs.writeFileSync(out, JSON.stringify(collection, null, 2));
console.log('wrote', out);
