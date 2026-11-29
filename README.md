# GreenPlot

GreenPlot is a web app for urban gardeners and rooftop farming communities. Gardeners can track crops throughout the growing season and share seeds with other growers.

## Features

| Feature | What gardeners can do |
| --- | --- |
| Crop Journal | Record sowing dates, varieties, and seed sources. Add dated notes and photos, track growth stages, and browse the shared garden feed. Filter journals by garden, crop type, and status. |
| Seed Library | List seeds to share, search by crop type or availability, request seeds, and track borrowing history. Owners can approve or decline requests, and borrowers can cancel pending requests or record returns. |
| Gardener accounts | Create an account and sign in to manage journals, listings, and requests. |

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React, React Router, Vite, and Axios |
| Backend | Node.js, Express, and Multer |
| Database | MongoDB and Mongoose |

## Run locally

You’ll need Node.js 20.19+ or 22.12+, npm, and a MongoDB Atlas cluster or a local MongoDB replica set. Seed stock and request updates use MongoDB transactions.

Use a checkout with the frontend and backend code, available on the [humaira branch](https://github.com/humu14/GreenPlot/tree/humaira). From the repository root, copy the environment template.

```powershell
Copy-Item server/.env.example server/.env
```

Set `MONGO_URI` in `server/.env` to your MongoDB connection string. The default API port is `1683`, and `CLIENT_URL` is `http://localhost:5173`.

In the first terminal, start the backend.

```powershell
cd server
npm install
npm start
```

In a second terminal, start the frontend from the repository root.

```powershell
cd client
npm install
npm run dev
```

Open [GreenPlot](http://localhost:5173) to register a gardener account. Check the [API health endpoint](http://127.0.0.1:1683/api/health) to confirm the database connection.

## Project layout

| Path | Contents |
| --- | --- |
| `client/` | React pages, forms, and API client |
| `server/` | Express routes, controllers, and MongoDB models |
| `server/uploads/` | Local storage for journal photos |
| `postman/` | API collection and collection generator |
| `docs/` | Project and API reference materials |

## API workflows

| Area | API routes |
| --- | --- |
| Gardener accounts | `/api/auth/register` and `/api/auth/login` |
| Crop journals and entries | `/api/journals` and `/api/journals/:id/entries` |
| Seed listings and borrowing history | `/api/seeds` and `/api/seeds/:id/history` |
| Incoming and outgoing seed requests | `/api/seeds/:id/requests` and `/api/seed-requests` |

Import [the Postman collection](https://github.com/humu14/GreenPlot/blob/humaira/postman/GreenPlot.postman_collection.json) to explore the routes. Run **0. Auth** first to populate the collection’s user IDs. When adding a photo to a journal entry, select a local image for the `photos` form field. Use a separate pending request when trying each of the approve, decline, and cancel actions.

The current API accepts caller-supplied user IDs and is intended for local development. A public deployment requires server-side authentication and authorization.
