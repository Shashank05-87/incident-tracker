import { z } from 'zod';

// Not strict, like listQuery: unrecognised query params are dropped. `days` arrives as a string.
export const statsQuery = z.object({
  days: z.coerce.number().int().min(1).max(365).optional(),
});
