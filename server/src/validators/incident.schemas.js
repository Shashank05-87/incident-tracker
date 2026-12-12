import mongoose from 'mongoose';
import { z } from 'zod';

import { STATUSES, SEVERITIES, ENVIRONMENTS } from '../utils/constants.js';

// Field shapes shared by create, update and alert ingestion. Limits mirror the Incident model.
export const fields = {
  title: z.string().trim().min(3).max(120),
  description: z.string().max(2000),
  service: z.string().trim().min(1).max(100),
  environment: z.enum([...ENVIRONMENTS]),
  source: z.string().trim().min(1).max(100),
  severity: z.enum([...SEVERITIES]),
  assignee: z.string().trim().min(1).max(100),
};

// Strict: unknown keys (including `status`, which can't be set on create) are rejected.
export const createIncident = z.strictObject({
  title: fields.title,
  description: fields.description.optional(),
  service: fields.service,
  environment: fields.environment.optional(),
  source: fields.source.optional(),
  severity: fields.severity,
  assignee: fields.assignee.optional(),
});

// Strict: `status` is not editable here (it gets its own endpoint), so sending it is a 400.
// The "at least one field" check only runs when the body has no other issues; otherwise
// { status } alone would report both the unknown key and "at least one field". unrecognized_keys
// is not an aborting issue, so zod's default would still run the refine — hence the explicit `when`.
export const updateIncident = z
  .strictObject(Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, s.optional()])))
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field is required',
    when: (payload) => payload.issues.length === 0,
  });

// Not strict: unrecognised query params are dropped. Values arrive as strings, so page/limit are coerced.
export const listQuery = z.object({
  status: z.enum([...STATUSES]).optional(),
  severity: z.enum([...SEVERITIES]).optional(),
  service: z.string().trim().min(1).max(100).optional(),
  environment: z.enum([...ENVIRONMENTS]).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Lifecycle bodies. Strings are trimmed and must be non-empty, so whitespace never counts as a value.
// Express 5 leaves req.body undefined when no JSON body is sent, so optional bodies default to {}.
const text = (max) => z.string().trim().min(1).max(max);
const author = text(60);

export const acknowledgeIncident = z.strictObject({
  assignee: text(60),
});

export const resolveIncident = z
  .strictObject({
    author: text(2000).optional(),
    summary: text(2000).optional(),
    rootCause: text(2000).optional(),
  })
  .default({});

export const reopenIncident = z
  .strictObject({
    author: author.optional(),
    reason: text(2000).optional(),
  })
  .default({});

export const addNote = z.strictObject({
  message: text(1000),
  author: author.optional(),
});

// Only 24-character hex strings; isValidObjectId would also accept any 12-character string.
export const idParams = z.object({
  id: z.string().refine((id) => mongoose.isObjectIdOrHexString(id), { message: 'Invalid id' }),
});
