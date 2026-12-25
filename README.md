# GreenPlot

GreenPlot is a web app for urban gardeners and rooftop farming communities. Gardeners can find community plots, track crops, identify plants, and share seeds with other growers.

## Features

| Feature | What gardeners can do |
| --- | --- |
| Crop Journal | Record sowing dates, varieties, and seed sources. Add dated notes and photos, track growth stages, and browse the shared garden feed. Filter journals by garden, crop type, and status. |
| Garden & Plot Registry | Coordinators register and map gardens, add photos and numbered plots, and track plot availability. Approved gardens appear on the map with available plots and coordinator contact details. |
| Plant Identification | Upload a photo for likely species, confidence scores, and care notes where available. Review saved results and ask other members of an approved garden to confirm low-confidence identifications. |
| Seed Library | List seeds to share, search by crop type or availability, request seeds, and track borrowing history. Owners can approve or decline requests, and borrowers can cancel pending requests or record returns. |
| Plot Booking & Allocation | Find plots by garden, season dates, size, and sunlight. Request a plot or join its waitlist. Coordinators can review requests, warn gardeners about unattended plots, and release them after the notice period. |
| Seasonal Planting Calendar | Browse monthly sowing, transplant, and harvest windows. Filter by crops in your journal and estimate transplant and harvest dates from a sowing date. Administrators enter crop schedules. |
| Harvest Log | Record harvests by crop and season in kilograms or whole items. Edit and delete your records, filter by crop, season, or year, and see totals by crop. |
| Community Q&A | Ask and answer gardening questions, search by title or description, filter by crop or problem tag, upvote answers, and accept one answer to your question. |
| Plot Tasks | Set recurring plot reminders, sync them to Google Calendar, and mark work done. Coordinators see tasks overdue by three days on their active plots. |
| Harvest Swaps | Offer surplus produce for a swap or giveaway, review and accept requests, send pickup confirmations, and rate completed exchanges. |
| Weather Alerts | View a five-day garden forecast and receive in-app alerts for heavy rain, heatwaves, and strong wind in your gardens. |
| Workshops & Events | Host events with seat limits, register or join a waitlist, sync confirmed seats to Google Calendar, and record attendance. |
| Gardener accounts | Create an account and sign in to manage journals, listings, and requests. |

## Team contributions by feature

| Team member | Module 1 | Module 2 | Module 3 |
| --- | --- | --- | --- |
| Humaira Ayesha | Crop Journal | Seed Library | Harvest Log<br>Community Q&A |
| Sumaiya Islam | Garden & Plot Registry | Plot Booking & Allocation | Plot Tasks<br>Harvest Swaps |
| Samiha Nowshin | Plant Identification | Seasonal Planting Calendar | Weather Alerts<br>Workshops & Events |

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React, React Router, Vite, and Axios |
| Backend | Node.js, Express, and Multer |
| Database | MongoDB and Mongoose |
| External services | OpenStreetMap, Plant.id, Cloudinary, Google Calendar, Resend, and OpenWeatherMap |

## Run locally

You’ll need Node.js 20.19+ or 22.12+, npm, and a MongoDB Atlas cluster or a local MongoDB replica set. Seed stock and request updates use MongoDB transactions.

From the repository root, copy the environment template if you are setting up the app for the first time.

```powershell
Copy-Item server/.env.example server/.env
```

Set `MONGO_URI` in `server/.env` to your MongoDB connection string. The default API port is `1683`, and `CLIENT_URL` is `http://localhost:5173`.

### Restore journal images

With the shared database configured, `npm start` and `npm run dev` in `server` automatically restore missing journal images. To sync manually from the repository root, run `npm --prefix server run images:sync`. Existing files are skipped. Demo photos come from Git, other local photos from MongoDB. Cloudinary photos and database-backed gardens, swaps and identifications are served directly.

On a machine holding older original files, run `npm --prefix server run images:sync -- --backup` to upload referenced local originals to the configured database. Only do this for photos intended for that database. People with database access can download private journal photos too. Local copies remain on disk after sync. If an original is unavailable, the journal shows a labeled sample until the original is restored.

### Optional services

Set `PLANT_ID_API_KEY` in the same file to enable photo identification. Keep the key on the server. [Plant.id API access](https://admin.kindwise.com/public/docs)

Set `CLOUDINARY_URL` in `server/.env` to your Cloudinary product environment's API URL (`cloudinary://<api_key>:<api_secret>@<cloud_name>`) to store new crop journal photos in Cloudinary. GreenPlot serves the images through its journal access checks. With the setting empty, new journal uploads are saved locally and backed up in MongoDB. [Cloudinary Upload API](https://cloudinary.com/documentation/image_upload_api_reference)

For Google Calendar sync, enable the Calendar API and create a **Web application** OAuth client. Set `GOOGLE_CALENDAR_CLIENT_ID` and `GOOGLE_CALENDAR_CLIENT_SECRET`, and generate a stable encryption key for `GOOGLE_CALENDAR_TOKEN_KEY` using `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Register `http://localhost:5173/api/google-calendar/callback` with the OAuth client for local development. For a deployed app, register its HTTPS callback and set `GOOGLE_CALENDAR_REDIRECT_URI` to that URL. Users connect their own accounts from **Plot Tasks**. The app syncs plot reminders and confirmed workshops, and **Sync now** retries failed updates. [Google OAuth web application setup](https://developers.google.com/identity/protocols/oauth2/web-server)

For harvest swap emails, enable Google 2-Step Verification and create a [Google app password](https://myaccount.google.com/apppasswords). Set `GMAIL_USER` to your Gmail address and `GMAIL_APP_PASSWORD` to the app password in `server/.env`, then restart the backend. Keep these credentials local. Gmail takes priority when both fields are filled. Otherwise the server uses `RESEND_API_KEY` and `RESEND_FROM_EMAIL` with a verified Resend domain.

Use real inboxes for the owner and requester. Accepting a request sends each participant a separate pickup email. Either participant can retry failed confirmations within 24 hours. The demo addresses ending in `.test` are for local sign-in only.

Set `OPENWEATHER_API_KEY` to enable five-day forecasts and daily in-app alerts. The server refreshes each approved garden's forecast every 24 hours while running. Alerts appear for garden members and active plot holders. GreenPlot flags at least 10 mm of rain in three hours, wind or gusts of 50 km/h or more, and temperatures of at least 35 °C on consecutive days. [OpenWeatherMap five-day forecast](https://openweathermap.org/api/forecast5)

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

To populate a demo database, run `npm run seed:demo` from `server`. The command adds linked gardeners, coordinators, gardens, bookings, crop journals, seed listings, planting schedules, identification examples, harvest records, community questions, plot tasks, harvest swaps, and workshops. Rerun it to add missing sample records and repair missing demo area assignments. Existing accounts keep their passwords. Sample records include a flagged task and a waitlisted workshop registration. The seeder uses bundled photos and does not send emails, write to Google Calendar, or insert weather forecasts. Sample login credentials are saved to the ignored `server/demo-logins.local.json` file.

## Garden approval and community review

Register the account that will administer the installation. From the `server` folder, run the following command with its email.

```powershell
npm run promote-admin -- admin@example.com
```

Sign in as that administrator or reload the app after changing the role. From **Gardens**, users can apply to coordinate a neighborhood. Each area can have one coordinator, who can register gardens and manage gardens and plot bookings across that area. Administrators review applications and garden registrations and can set the area on older garden records.

At startup, the server imports existing area approvals. If older data lists multiple coordinators for one area, the first active coordinator by account ID keeps the area during import. Administrators can reject pending garden-specific applications so users can reapply for an area. Users with only a previous garden-specific assignment need an approved area application, and older gardens without an area stay under administrator management until an administrator sets their area.

Search the garden directory by name, area, or address to filter the cards and map pins. Each garden has a location map and a directions link. Coordinators can add in-person visit instructions when editing a garden. Once the garden is approved, visitors can use its email link to arrange a visit.

Members can join an approved garden from its detail page. An identification below 60% confidence, or one with no match, can be shared with a joined garden. Other members can confirm or suggest a species from the garden’s shared identifications page.

## Plot bookings and planting schedules

Open **Plot Booking** and choose a season start and end date to see which plots are free. When requests overlap, the coordinator handles them in order of arrival. Gardeners can record plot care from **My plot bookings**. After 21 days of inactivity on an active booking, the coordinator can issue an in-app warning. The gardener has seven days to record care before the coordinator can release the plot.

From **Planting Calendar**, an administrator can add a schedule for each crop and growing season, choose its sowing, transplant, and harvest months, and enter the days from sowing to transplant and harvest. Leave transplant fields empty for direct-sown crops. The calendar uses schedules entered in the app.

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
| Gardens, plots, and memberships | `/api/gardens` and `/api/gardens/:id/membership` |
| Coordinator applications | `/api/coordinator-applications` |
| Plant identification and community confirmation | `/api/identifications` and `/api/identifications/:id/confirmations` |
| Crop journals and entries | `/api/journals` and `/api/journals/:id/entries` |
| Seed listings and borrowing history | `/api/seeds` and `/api/seeds/:id/history` |
| Incoming and outgoing seed requests | `/api/seeds/:id/requests` and `/api/seed-requests` |
| Plot availability, requests, and allocation | `/api/plot-bookings/plots` and `/api/plot-bookings` |
| Planting schedules and date estimates | `/api/planting-calendar` and `/api/planting-calendar/:id/estimate` |
| Personal harvest history and totals | `/api/harvests` and `/api/harvests/:id` |
| Community questions, answers, and votes | `/api/questions`, `/api/questions/:id`, and `/api/questions/:id/answers` |
| Recurring plot tasks and coordinator flags | `/api/tasks`, `/api/tasks/:id/complete`, and `/api/tasks/flags` |
| Harvest swap listings, requests, and ratings | `/api/harvest-swaps`, `/api/harvest-swaps/:id/requests`, and `/api/harvest-swaps/:id/rating` |
| Five-day forecasts and garden alerts | `/api/weather/gardens/:id` and `/api/weather/alerts` |
| Workshops, registration, and attendance | `/api/workshops`, `/api/workshops/:id/registration`, and `/api/workshops/:id/roster` |
| Google Calendar connection and sync | `/api/google-calendar/connect` and `/api/google-calendar/sync` |

Import [the Postman collection](postman/GreenPlot.postman_collection.json) and register the owner and borrower under **0. Auth**. Run the matching login request before switching roles so Postman’s cookie jar uses the right account. Use the same host throughout. When adding a photo to a journal entry, select a local image for the `photos` form field. Use a separate pending request when trying each of the approve, decline, and cancel actions.

Crop Journal and Seed Library use GreenPlot’s session cookie. Use `mine=true` to list your own journals or seeds and `type=incoming` or `type=outgoing` to list your seed requests. Journal photos follow the journal’s visibility. A garden-feed journal is visible to signed-in gardeners, and a private journal is visible to its owner.
