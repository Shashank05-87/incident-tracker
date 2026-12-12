// Seed a development database with realistic incidents, created through the service layer so incident
// numbers, timelines and dedup behave exactly as they do through the API.
//
//   npm run seed             add the seed data to whatever is there
//   npm run seed -- --reset  delete all incidents and counters first
//
// Every service call gets an explicit `now`, spreading the data over the last 30 days so the stats
// endpoint (MTTA, MTTR, ?days=) has something meaningful to show.
import 'dotenv/config';
import mongoose from 'mongoose';

import { connectDB } from '../src/config/db.js';
import Incident from '../src/models/Incident.js';
import Counter from '../src/models/Counter.js';
import { ingestAlert } from '../src/services/alert.service.js';
import { acknowledge, resolve, addNote } from '../src/services/incident.service.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed: NODE_ENV is "production".');
  process.exit(1);
}

const reset = process.argv.includes('--reset');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

// `ago`: when the first alert fired, relative to now. Every later step is an offset from that moment.
// `repeats`: further identical alerts (optionally at another severity) that should deduplicate.
const scenarios = [
  {
    ago: 29 * DAY,
    alert: { title: 'Checkout API 5xx rate above 5%', service: 'checkout', severity: 'critical',
      source: 'datadog', environment: 'prod', description: 'Error rate on POST /checkout spiked after the 14:00 deploy.' },
    repeats: [{ after: 3 * MIN }, { after: 7 * MIN }],
    ack: { after: 6 * MIN, assignee: 'alice' },
    notes: [{ after: 20 * MIN, author: 'alice', message: 'Rolled back to the previous release; error rate dropping.' }],
    resolve: { after: 55 * MIN, author: 'alice', summary: 'Bad deploy caused 5xx on checkout for 55 minutes.',
      rootCause: 'Missing database migration for the new discount column.' },
  },
  {
    ago: 24 * DAY,
    alert: { title: 'Payment provider latency p99 > 3s', service: 'payments', severity: 'warning',
      source: 'prometheus', environment: 'prod' },
    repeats: [{ after: 10 * MIN, severity: 'critical' }],
    ack: { after: 14 * MIN, assignee: 'bob' },
    resolve: { after: 3 * HOUR, author: 'bob', summary: 'Upstream provider degradation; failed over to the secondary provider.',
      rootCause: 'Third-party payment gateway incident in eu-west.' },
  },
  {
    ago: 21 * DAY,
    alert: { title: 'Login failures spike', service: 'auth', severity: 'critical', source: 'pagerduty', environment: 'prod' },
    ack: { after: 4 * MIN, assignee: 'carol' },
    resolve: { after: 40 * MIN, author: 'carol', summary: 'Expired signing certificate rejected all new sessions.',
      rootCause: 'Certificate rotation job failed silently two weeks earlier.' },
  },
  {
    ago: 17 * DAY,
    alert: { title: 'Search index lag above 10 minutes', service: 'search', severity: 'warning', source: 'grafana', environment: 'staging' },
    ack: { after: 45 * MIN, assignee: 'dave' },
    resolve: { after: 5 * HOUR, author: 'dave', summary: 'Indexer worker restarted.', rootCause: 'Worker leaked memory and stalled.' },
  },
  {
    ago: 12 * DAY,
    alert: { title: 'Email delivery queue backing up', service: 'notifications', severity: 'info',
      source: 'datadog', environment: 'prod' },
    repeats: [{ after: 30 * MIN }, { after: 60 * MIN }, { after: 90 * MIN }],
    ack: { after: 2 * HOUR, assignee: 'erin' },
    resolve: { after: 6 * HOUR, author: 'erin', summary: 'Queue drained after the SMTP relay rate limit was raised.',
      rootCause: 'Marketing campaign exceeded the relay rate limit.' },
  },
  {
    ago: 8 * DAY,
    alert: { title: 'Inventory sync job failed', service: 'inventory', severity: 'warning', source: 'prometheus', environment: 'dev' },
    ack: { after: 3 * HOUR, assignee: 'frank' },
    resolve: { after: 26 * HOUR, author: 'frank', summary: 'Fixed the job configuration.', rootCause: 'Wrong credentials in the dev secret.' },
  },
  {
    ago: 5 * DAY,
    alert: { title: 'Checkout cart service OOM restarts', service: 'checkout', severity: 'critical', source: 'datadog', environment: 'staging' },
    repeats: [{ after: 15 * MIN }],
    ack: { after: 9 * MIN, assignee: 'alice' },
    resolve: { after: 2 * HOUR, author: 'alice', summary: 'Raised the memory limit and fixed the cache eviction bug.',
      rootCause: 'Unbounded in-memory cart cache.' },
  },
  // Still open: acknowledged.
  {
    ago: 2 * DAY,
    alert: { title: 'Auth token refresh errors', service: 'auth', severity: 'warning', source: 'grafana', environment: 'prod' },
    repeats: [{ after: 40 * MIN }],
    ack: { after: 25 * MIN, assignee: 'carol' },
    notes: [{ after: 1 * HOUR, author: 'carol', message: 'Affects only mobile clients on app version 4.2.' }],
  },
  {
    ago: 20 * HOUR,
    alert: { title: 'Payments webhook retries increasing', service: 'payments', severity: 'info', source: 'datadog', environment: 'prod' },
    ack: { after: 2 * HOUR, assignee: 'bob' },
  },
  // Still open: triggered.
  {
    ago: 6 * HOUR,
    alert: { title: 'Search API error rate elevated', service: 'search', severity: 'critical', source: 'pagerduty', environment: 'prod' },
    repeats: [{ after: 5 * MIN }, { after: 10 * MIN }, { after: 20 * MIN }],
  },
  {
    ago: 3 * HOUR,
    alert: { title: 'Notification push latency high', service: 'notifications', severity: 'warning', source: 'prometheus', environment: 'staging' },
  },
  {
    ago: 40 * MIN,
    alert: { title: 'Inventory stock count mismatch', service: 'inventory', severity: 'info', source: 'grafana', environment: 'prod' },
    repeats: [{ after: 15 * MIN, severity: 'warning' }],
  },
];

async function seedScenario(scenario, nowMs) {
  const start = nowMs - scenario.ago;
  const at = (after) => ({ now: new Date(start + after) });

  const { deduplicated, incident } = await ingestAlert(scenario.alert, at(0));
  if (deduplicated) {
    console.warn(`  skipped "${scenario.alert.title}": an open incident for it already exists (${incident.key})`);
    return null;
  }

  // Run the remaining steps in time order so timelines read chronologically.
  const steps = [
    ...(scenario.repeats ?? []).map((r) => ({
      after: r.after,
      run: () => ingestAlert({ ...scenario.alert, severity: r.severity ?? scenario.alert.severity }, at(r.after)),
    })),
    ...(scenario.ack
      ? [{ after: scenario.ack.after, run: () => acknowledge(incident.id, { assignee: scenario.ack.assignee }, at(scenario.ack.after)) }]
      : []),
    ...(scenario.notes ?? []).map((n) => ({
      after: n.after,
      run: () => addNote(incident.id, { message: n.message, author: n.author }, at(n.after)),
    })),
    ...(scenario.resolve
      ? [{ after: scenario.resolve.after, run: () => {
          const { after, ...body } = scenario.resolve;
          return resolve(incident.id, body, at(after));
        } }]
      : []),
  ].sort((a, b) => a.after - b.after);

  for (const step of steps) await step.run();
  return Incident.findById(incident.id);
}

async function main() {
  await connectDB();

  // Replaces the old { fingerprint, status } index with the unique partial one on existing databases.
  await Incident.syncIndexes();

  if (reset) {
    const [incidents] = await Promise.all([Incident.deleteMany({}), Counter.deleteMany({})]);
    console.log(`Reset: deleted ${incidents.deletedCount} incidents and all counters.`);
  }

  const nowMs = Date.now();
  let created = 0;
  for (const scenario of scenarios) {
    const incident = await seedScenario(scenario, nowMs);
    if (!incident) continue;
    created += 1;
    console.log(
      `  ${incident.key}  ${incident.status.padEnd(12)} ${incident.severity.padEnd(8)} ` +
        `${incident.environment.padEnd(7)} alerts=${incident.alertCount}  ${incident.title}`,
    );
  }
  console.log(`Seeded ${created} incident(s).`);
}

try {
  await main();
} catch (err) {
  console.error('Seed failed:', err);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
