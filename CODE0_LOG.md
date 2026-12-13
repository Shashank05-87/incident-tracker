
# Code0 Development Log

## Activity 1: Backend scaffold
- **Task:** Backend scaffold. Express 5, Mongoose 9, health check, error handling.
- **What I asked Code0:** To plan the `server/` structure, with `app.js` and `server.js` kept separate so the app can be tested with Supertest.
- **What it suggested:** A 3-task plan covering the folder layout, the Mongoose connection, the middleware, `GET /api/health`, and JSON 404 and error handlers.
- **What I verified independently:**
  - Reviewed the plan and caught a dotenv import-order bug. ES module imports are hoisted, so loading `.env` after importing `app.js` would leave the CORS origin undefined, which the cors package treats as allow-all. Had Code0 put `import 'dotenv/config'` first.
  - Required `await connectDB()` before `app.listen()`, so the server never accepts requests without a database.
  - Ran `npm audit` and found 2 critical CVEs in the MongoDB driver bundled with Mongoose 8. Upgraded to Mongoose 9 before writing any models, upgraded to Express 5 so failed async routes reach the error handler automatically, and replaced nodemon with Node's built-in `--watch`. Result: 0 vulnerabilities.
  - Tested `GET /api/health` (returns `db: "connected"`) and an unknown route (returns a JSON 404) in Postman.
- **Outcome:** The server runs, connects to MongoDB Atlas, and returns every error as JSON in the same format.
## Activity 2: Incident data model and status rules
- **Task:** Incident and Counter Mongoose models, status-transition rules, unit tests.
- **What I asked Code0:** To plan the models using Mongoose 9's current APIs, a pure `canTransition()` module, and tests with Node's built-in test runner.
- **What it suggested:** A plan checked against the installed Mongoose 9 type definitions (async hooks with no `next()`, `returnDocument: 'after'`), an atomic counter for INC-1001-style numbers, and an `Object.hasOwn` guard against `"__proto__"`-style inputs.
- **What I verified independently:**
  - Caught Mongoose's reserved `type` key in the timeline subdocument and had it declared explicitly, so entries aren't misread as a String type.
  - Moved the shared lists into `constants.js` so the model, the rules and the future validators use the same lists.
  - Cleaned up the API output so the JSON has just `id` and `key`, with no `_id` or `__v`.
  - Noted that Mongoose 9.13 deprecates `validateSync()`. Validators will use `await doc.validate()`.
  - Ran `npm test`: 17/17 pass (allowed moves, skipped steps, moving backwards, unknown and prototype-key inputs, moving to the same status).
- **Outcome:** Statuses can only move triggered → acknowledged → resolved, plus reopen. That rule is enforced in one tested module.
## Activity 3: Incident API with validation and integration tests
- **Task:** Create, list, get, update and delete endpoints for incidents, with zod validation, error mapping, and Supertest tests against an in-memory MongoDB.
- **What I asked Code0:** To plan the API on Express 5 and Mongoose 9 (`req.query` is read-only in Express 5), with strict schemas, regex-escaped search, and tests.
- **What it suggested:** A 4-task plan. It confirmed Express 5's `req.query` behaviour in the source, and flagged that `isValidObjectId` accepts any 12-character string.
- **What I verified independently:**
  - Switched to `isObjectIdOrHexString`, so a malformed ID gets a 400 instead of a 404, and kept request logs out of test output with a per-request `skip` check.
  - Ran `npm test`: 38/39. Diagnosed the failure: a status-only PATCH returned two errors, one with an empty field name, because the "at least one field" rule fired alongside the strict-key rejection. Had Code0 run that rule only when the body has no other errors, and report top-level errors under `body`/`query`/`params`. Result: 39/39.
  - Tested against Atlas in Postman: the first incident came back as INC-1001, the severity change appeared in the timeline, and a PATCH with a status was rejected.
- **Outcome:** A validated incident API. Unknown fields, bad IDs and regex special characters are all handled, and the tests cover it.
## Activity 4: Incident lifecycle (acknowledge, resolve, reopen, notes)
- **Task:** Status-change endpoints and timeline notes, with the rules in a service layer.
- **What I asked Code0:** To plan atomic status changes built on the existing `canTransition` rules: 409 for an invalid transition, a postmortem required to resolve critical incidents, and a reopen that clears ownership but keeps the history.
- **What it suggested:** Each status change as a single conditional `findOneAndUpdate`. It re-reads the incident only to decide between 404 and 409, and derives the allowed "from" status from the `ALLOWED` table.
- **What I verified independently:**
  - Specified atomic conditional updates, so two simultaneous acknowledges give exactly one 200 and one 409 (covered by a test), and 409 Conflict rather than 400 for invalid transitions.
  - Reviewed the plan: the severity check for critical resolves happens inside the same atomic update, so a severity change made at the same moment can't skip the root-cause requirement.
  - Code0 caught that the error handler would have returned a stack trace instead of field details for 400s, and added an `httpError` helper.
  - Ran `npm test`: all pass. Postman against Atlas: resolving a triggered incident returned 409, then acknowledge and resolve with a postmortem returned 200.
- **Outcome:** Incidents follow a strict lifecycle (triggered → acknowledged → resolved, plus reopen), safe against simultaneous requests, with a complete timeline.
## Activity 5: Alert deduplication, stats and seed data
- **Task:** `POST /api/alerts` with fingerprint deduplication and severity escalation, `GET /api/stats` (counts, MTTA, MTTR, dedup totals), and a seed script.
- **What I asked Code0:** To plan alert ingestion modelled on Shankh's alert suppression, with race safety enforced by the database, plus a single-aggregation stats endpoint and realistic seed data.
- **What it suggested:** Checked that the test MongoDB (8.3.16) supports a unique partial index on fingerprint for open incidents, an escalation filter that can never downgrade, and a retry on duplicate-key errors limited to fingerprint conflicts. It asked how seeded timestamps should work before planning.
- **What I verified independently:**
  - Chose the optional internal `now` parameter in the services (never read from the request), so seeded MTTA and MTTR are realistic and the HTTP API can't backdate anything.
  - Ran `npm test`: 78/78 pass, including 5 identical alerts sent at once producing exactly 1 incident with alertCount 5.
  - Ran the seed against Atlas: 12 incidents across 6 services, with 24 alerts folded into 12 incidents. Checked `/api/stats` in Postman.
- **Outcome:** Repeated alerts merge into one open incident, and the stats endpoint provides MTTA and MTTR, as Shankh's dashboard does.
## Activity 6: React frontend foundation and dashboard
- **Task:** Vite + React client with an API layer, a reusable data-fetching hook, and the dashboard (stats, filters, incident table).
- **What I asked Code0:** To plan a plain-CSS React app matched to the backend's exact response formats, with filters stored in the URL, debounced search, and protection against stale requests.
- **What it suggested:** It read the backend controllers first to match the API contract. It suggested a `useApi` hook that cancels outdated requests with AbortController and keeps the current data on screen while reloading, and ignoring invalid filter values in the URL instead of sending them to the server.
- **What I verified independently:**
  - Reviewed the plan against the backend: open = triggered + acknowledged, and the dedup sub-line is derived from `alerts.total − alerts.deduplicated`.
  - Ran `npm test` (53/53), `npm run build` and `npm run lint`, all passing.
  - Tested in the browser against the seeded Atlas data: filters survive a reload and the back button, the search waits before firing, clicking a row opens the incident, and stopping the server shows an error with a working Retry.
- **Outcome:** A working dashboard that shows MTTA, MTTR and dedup stats, with a filterable incident list whose filters live in the URL.
## Activity 7: Incident detail page, create form and alert simulator
- **Task:** Detail page (actions by status, severity change, delete, notes, timeline), create-incident form, and an alert simulator for demonstrating deduplication.
- **What I asked Code0:** To plan the pages matched to the server's exact routes and validators, with inline 400/409 errors and page updates taken from each API response.
- **What it suggested:** It mapped every route, including 201 vs 200 for deduplicated alerts, and used React 19 `useActionState` form actions.
- **What I verified independently:**
  - Rejected `useActionState` in favour of controlled inputs with an `onSubmit` handler and a pending flag per form. That's simpler to explain, and it avoids React 19 clearing form fields after a form action.
  - Ran `npm test` (74/74), `lint` and `build`, all passing.
  - Tested in the browser: acknowledge, a blocked critical resolve showing field errors, resolve with a postmortem, notes in the timeline, and the same alert sent twice deduplicating into one incident.
- **Outcome:** The complete incident workflow works in the UI, and deduplication can be demonstrated live.