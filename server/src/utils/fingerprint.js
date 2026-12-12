import { createHash } from 'node:crypto';

// Identity of an alert when the sender gives no fingerprint. Case and surrounding whitespace are
// ignored, and a missing environment counts as the model default ("prod"), so the same alert sent
// with and without `environment: "prod"` deduplicates.
export function deriveFingerprint({ source, service, environment, title }) {
  const key = `${source}|${service}|${environment ?? 'prod'}|${title}`.trim().toLowerCase();
  return createHash('sha256').update(key).digest('hex');
}
