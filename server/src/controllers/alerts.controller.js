import { ingestAlert as ingest } from '../services/alert.service.js';

// 201 when the alert opened a new incident, 200 when it was folded into an open one.
export async function ingestAlert(req, res) {
  const result = await ingest(req.validated.body);
  res.status(result.deduplicated ? 200 : 201).json(result);
}
