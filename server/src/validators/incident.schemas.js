import mongoose from 'mongoose';
import { z } from 'zod';

import { STATUSES, SEVERITIES, ENVIRONMENTS } from '../utils/constants.js';

// Field shapes shared by create and update. Limits mirror the Incident model.
const fields = {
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
export const updateIncident = z
  .strictObject(Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, s.optional()])))
  .refine((body) => Object.keys(body).length > 0, { message: 'At least one field is required' });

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

// Only 24-character hex strings; isValidObjectId would also accept any 12-character string.
export const idParams = z.object({
  id: z.string().refine((id) => mongoose.isObjectIdOrHexString(id), { message: 'Invalid id' }),
});
