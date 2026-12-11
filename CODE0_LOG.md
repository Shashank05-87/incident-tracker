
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