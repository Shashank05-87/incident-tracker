# Incident Tracker

An incident management application for engineering teams, built as a scoped-down project inspired by Frigga's Shankh. Monitoring tools send alerts to an HTTP endpoint; alerts that share a fingerprint are deduplicated into a single open incident. Each incident follows a strict lifecycle (triggered, acknowledged, resolved, with reopen) recorded in a timeline, and a stats endpoint reports mean time to acknowledge (MTTA) and mean time to resolve (MTTR). The stack is MongoDB, Express, React and Node.

## Features

- Alert ingestion at `POST /api/alerts`. An alert whose fingerprint matches an open incident increments its alert count instead of opening a new one. The sender can supply the fingerprint, or it is derived from source, service, environment and title.
- Severity escalation on deduplicated alerts. A more severe alert raises the incident's severity, and severity is never lowered.
- Manual incident creation, editing and deletion.
- A strict lifecycle: triggered → acknowledged → resolved, and resolved → triggered as a reopen. Any other transition is rejected.
- A critical incident can only be resolved with a postmortem summary and root cause.
- Each incident has a timeline of creation, status changes, severity changes, alerts and notes.
- Human-readable incident keys (`INC-1001`, `INC-1002`, …).
- Statistics: counts by status, open incidents by severity, MTTA, MTTR and alert deduplication totals, with an optional window of the last N days.
- A React client with three views:
  - a dashboard with stats, filters, title search and pagination;
  - an incident detail page with lifecycle actions, notes and the timeline;
  - a form to create incidents or simulate alerts.

## Screenshots

Dashboard with stats, filters and the incident list:

![Dashboard](docs/screenshots/dashboard.png)

Incident detail with lifecycle actions:

![Incident detail](docs/screenshots/incident-detail.png)

Incident timeline:

![Incident timeline](docs/screenshots/incident-timeline.png)

A repeated alert deduplicated into an existing incident:

![Alert deduplication](docs/screenshots/alert-dedup.png)

## Tech stack

| Area | Technology | Version |
| --- | --- | --- |
| Runtime | Node.js | 22+ |
| Database | MongoDB with Mongoose | Mongoose ^9.13.4 |
| API | Express | ^5.3.0 |
| Validation | zod | ^4.6.7 |
| Client | React, React DOM | ^19.3.1 |
| Routing | react-router | ^7.18.7 |
| Build and dev server | Vite | ^8.4.0 |
| Server tests | node:test (built in), Supertest, mongodb-memory-server | Supertest ^7.3.2, mongodb-memory-server ^12.0.0 |
| Client tests | Vitest, Testing Library (React, jest-dom), jsdom | Vitest ^5.1.2, @testing-library/react ^16.3.3 |
| Lint | oxlint | ^1.94.0 |

## Architecture

```mermaid
flowchart LR
    A[React client<br/>:5173] -->|/api/*| B[Vite dev proxy]
    B --> C[Express API<br/>:5000]
    C --> D[Service layer]
    D --> E[(MongoDB)]
```

In development the browser only talks to the Vite origin, and Vite proxies `/api` to the Express server on port 5000. In `server/src`, `routes/` declares each endpoint. The `validate` middleware checks params, query and body against the zod schemas in `validators/`. `controllers/` map the request to a response. `services/` hold the lifecycle, alert and stats logic. `models/` define the Incident and Counter schemas. Shared enums, the transition table, fingerprinting and regex escaping live in `utils/`, and JSON 404 and error handling live in `middleware/`.

## Key design decisions

- **Atomic status changes.** Each transition is a single conditional `findOneAndUpdate` that filters on the one status allowed to move to the target. If two requests race, one succeeds and the other gets `409 Conflict`. For critical incidents, the postmortem check happens inside the same update.
- **Race-safe deduplication.** A unique partial index on `fingerprint`, limited to open incidents, guarantees that identical alerts arriving at the same moment create one incident. Requests that lose the race get a duplicate-key error and retry as a deduplication.
- **Strict request schemas.** Body schemas are `z.strictObject`, so unknown keys are rejected with `400`. Fields such as `status` or `alertCount` cannot be set through create, update or alert payloads.
- **Escaped search.** The `q` title search passes through `escapeRegex` before it reaches MongoDB, so regex metacharacters are matched literally.
- **Internal `now` parameter.** Every service function accepts an optional `{ now }` used for the timestamps it writes. Controllers never pass it, so the HTTP API cannot backdate anything. The seed script passes it to spread data over 30 days, which gives realistic MTTA and MTTR values.
- **Client data fetching.** Dashboard filters are kept in the URL, so they survive a reload and the back button. The `useApi` hook gives each request its own `AbortController` and ignores responses from superseded requests, so a slow stale response cannot overwrite a newer one.

## API reference

All routes are prefixed with `/api`.

| Method | Path | Purpose | Success |
| --- | --- | --- | --- |
| GET | `/health` | Server and database connection status | 200 |
| POST | `/incidents` | Create an incident | 201 |
| GET | `/incidents` | List incidents (filters: `status`, `severity`, `service`, `environment`, `q`; `page`, `limit`) | 200 |
| GET | `/incidents/:id` | Get one incident | 200 |
| PATCH | `/incidents/:id` | Update fields other than status | 200 |
| DELETE | `/incidents/:id` | Delete an incident | 204 |
| POST | `/incidents/:id/acknowledge` | triggered → acknowledged (requires `assignee`) | 200 |
| POST | `/incidents/:id/resolve` | acknowledged → resolved (postmortem required if critical) | 200 |
| POST | `/incidents/:id/reopen` | resolved → triggered | 200 |
| POST | `/incidents/:id/notes` | Add a note to the timeline | 201 |
| POST | `/alerts` | Ingest an alert | 201 new incident, 200 deduplicated |
| GET | `/stats` | Counts, MTTA, MTTR (ms) and dedup totals; optional `days` (1-365) | 200 |

Errors use the shape `{ "error": { "message": "...", "details": ... } }`. Validation failures return `400` with field-level details. An unknown incident returns `404`. A transition that is not allowed from the current status returns `409`.

## Getting started

Prerequisites: Node.js 22 or later, and a MongoDB connection string (local or Atlas).

```bash
# 1. Configure the server
cp server/.env.example server/.env
# Edit server/.env: PORT (default 5000), MONGODB_URI, CLIENT_URL (default http://localhost:5173)

# 2. Install dependencies
cd server && npm install
cd ../client && npm install

# 3. Seed the database (deletes existing incidents and counters first)
cd ../server
npm run seed -- --reset

# 4. Start the API (from server/)
npm run dev

# 5. In a second terminal, start the client (from client/)
npm run dev
```

Then open http://localhost:5173.

## Testing

```bash
cd server && npm test   # node:test + Supertest against an in-memory MongoDB, no external database needed
cd ../client && npm test   # Vitest + Testing Library in jsdom
```

Current results: 78 server tests and 74 client tests, all passing. The client also has `npm run lint` (oxlint) and `npm run build`.

## AI-assisted development with Code0

The project was built with Code0. Code0 planned each stage; I reviewed each plan, changed it where needed, and verified the result. The main activities:

- **Backend scaffold.** Code0 planned the Express and Mongoose structure. I caught a dotenv import-order bug that would have left the CORS origin undefined, which allows every origin. Running `npm audit` found two critical CVEs in the MongoDB driver bundled with Mongoose 8. I upgraded to Mongoose 9 and Express 5 before writing any models, which left 0 vulnerabilities.
- **Incident API.** Code0 flagged that `isValidObjectId` accepts any 12-character string. I switched to `isObjectIdOrHexString`, so a malformed id returns 400 rather than 404. A first run passed 38/39 tests. I traced the failure to a status-only PATCH that reported two errors, and had the "at least one field" rule run only when the body has no other errors. The result was 39/39.
- **Incident lifecycle.** I specified atomic conditional updates and 409 for invalid transitions. A test confirms that two simultaneous acknowledges give exactly one 200 and one 409. In review I confirmed that the critical-incident postmortem check runs inside the same update, so a severity change made at the same moment cannot bypass it.
- **Alert deduplication and stats.** Code0 confirmed that the test MongoDB supports a unique partial index on open fingerprints and limited the duplicate-key retry to fingerprint conflicts. I chose the internal `now` parameter so seeded MTTA and MTTR are realistic without letting the API backdate anything. Five identical alerts sent at once produce one incident with an alert count of 5, and the suite passed 78/78.
- **Frontend.** Code0 proposed React 19 `useActionState` form actions. I chose controlled inputs with an `onSubmit` handler and a pending flag per form instead. That approach is simpler to explain and avoids React 19 resetting fields after a form action. The client tests (74/74), lint and build pass, and I checked the lifecycle and alert deduplication by hand in the browser.

The full log is in [CODE0_LOG.md](CODE0_LOG.md).

## Known limitations

- There is no authentication or authorisation. That includes `POST /api/alerts`, so anyone who can reach the server can create incidents.
- There are no notifications, escalation timers or on-call schedules.
- Reopening an incident while another open incident has the same fingerprint fails with a generic `409 Duplicate key` response, not a specific message.
- Incident numbers can skip. A number is taken from the counter before the incident is inserted, so a create that fails, or loses a deduplication race, still uses one up.
- Status, severity and environment lists are duplicated between `server/src/utils/constants.js` and `client/src/constants.js` and must be kept in step by hand.
- The application is not deployed. It runs locally only.

## Postman collection

[docs/postman/incident-tracker.postman_collection.json](docs/postman/incident-tracker.postman_collection.json) covers every endpoint. The requests are grouped into Incidents, Lifecycle, Alerts and Stats folders, plus a top-level health check. Example bodies follow the server's validators.

To use it:

1. In Postman, choose **Import** and select the file.
2. The collection variable `baseUrl` defaults to `http://localhost:5000`. Change it under the collection's **Variables** tab if the server runs elsewhere.
3. Run **Incidents → Create incident** or **Alerts → Ingest alert**. A test script stores the returned id in the `incidentId` variable, which the get, update, delete and lifecycle requests use.
4. To walk the lifecycle, run Acknowledge, Resolve and then Reopen. To see deduplication, send the same alert twice: the first returns 201, the second 200 with `deduplicated: true`.
