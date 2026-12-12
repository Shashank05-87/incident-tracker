import { z } from 'zod';

import { fields } from './incident.schemas.js';

// Strict: unknown keys (status, assignee, alertCount, …) are rejected. `source` is required here,
// unlike manual incident creation, because it is part of the derived fingerprint.
export const ingestAlert = z.strictObject({
  title: fields.title,
  service: fields.service,
  severity: fields.severity,
  source: fields.source,
  environment: fields.environment.optional(),
  description: fields.description.optional(),
  fingerprint: z.string().trim().min(1).max(200).optional(),
});
