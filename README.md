# GreenPlot – CSE471 Assignment 03 (API)

Humaira Ayesha · 23301683 · Group 10 · Section 01

MERN implementation of two GreenPlot features:

- **Feature 01 – Crop Journal**: journals per crop, dated entries with notes and photos (create, edit, delete).
- **Feature 02 – Seed Library**: share seeds, search/filter by crop type, request → approve/decline → return, stock and borrowing history.

| Part | Stack | Port |
|---|---|---|
| `server/` | Express + Mongoose (MongoDB Atlas, db `greenplot`), multer uploads, no tokens | **1683** |
| `client/` | React 19 + Vite + React Router, proxies `/api` and `/uploads` to 1683 | 5173 |
| `postman/` | Postman collection (v2.1) for every endpoint | |
| `docs/` | Filled assignment document (add Postman screenshots) | |

## Run

```bash
cd server && npm install && npm start     # http://127.0.0.1:1683
cd client && npm install && npm run dev   # http://localhost:5173
```

`server/.env` (not committed, see `.env.example`):

```
PORT=1683
MONGO_URI=mongodb+srv://<user>:<password>@crypto.ocpm6zd.mongodb.net/greenplot
CLIENT_URL=http://localhost:5173
```

Seed request and stock changes use MongoDB transactions. Use Atlas or a local replica set.

## Postman

Import `postman/GreenPlot.postman_collection.json`. No token is needed. Run **0. Auth** first; the test
scripts save `userId`, `userId2`, `journalId`, `entryId`, `seedId` and `requestId` automatically, so the rest
runs in order. The acting user is sent as a plain id: `owner` when creating, `borrower` when requesting seeds.
For "Add journal entry", pick an image in the `photos` form field.
"Decline" and "Cancel" only work on a *pending* request; after "Approve" they return 400 by design.

Regenerate the collection: `node postman/build-collection.js`.

## Endpoints

The assignment API uses user IDs from Register/Login and does not verify the caller's identity.

| Method | URL | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Sign up (gardener), returns user |
| POST | `/api/auth/login` | Log in, returns user |
| POST | `/api/journals` | Create crop journal; body needs `owner` (JSON or multipart with `coverPhoto`) |
| GET | `/api/journals?owner=&garden=&cropType=&status=&search=` | List journals (no `owner` = garden feed) |
| GET | `/api/journals/:id` | Journal with entries. For a private journal, send its `owner` id as a query parameter. |
| PUT | `/api/journals/:id` | Update journal |
| DELETE | `/api/journals/:id` | Delete journal + photos |
| POST | `/api/journals/:id/entries` | Add entry (multipart: `date`, `note`, `stage`, `photos[]`) |
| PUT | `/api/journals/:id/entries/:entryId` | Edit entry (+ `removePhotos`) |
| DELETE | `/api/journals/:id/entries/:entryId` | Delete entry |
| POST | `/api/seeds` | List seeds to share; body needs `owner` |
| GET | `/api/seeds?search=&cropType=&availableOnly=&owner=` | Browse / filter library |
| GET | `/api/seeds/crop-types` | Crop types for the filter |
| GET | `/api/seeds/:id` | Seed listing |
| PUT | `/api/seeds/:id` | Update listing |
| DELETE | `/api/seeds/:id` | Delete listing (blocked while seeds are lent out) |
| POST | `/api/seeds/:id/requests` | Request packets; body needs `borrower` |
| GET | `/api/seeds/:id/history` | Borrowing history |
| GET | `/api/seed-requests?owner=<id>` or `?borrower=<id>` `&status=` | Incoming / outgoing requests |
| PATCH | `/api/seed-requests/:id/approve` | Owner approves (atomic stock decrement) |
| PATCH | `/api/seed-requests/:id/decline` | Owner declines |
| PATCH | `/api/seed-requests/:id/cancel` | Borrower cancels pending request |
| PATCH | `/api/seed-requests/:id/return` | Borrower returns seeds. Optional `returnedQuantity` defaults to the borrowed amount. The total stock adjusts for any difference. |

Note: the spec lists Cloudinary for journal photos; per the assignment ("build these APIs in your back end"),
photos are stored by the Express server in `server/uploads/`.
