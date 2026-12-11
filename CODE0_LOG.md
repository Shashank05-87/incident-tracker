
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