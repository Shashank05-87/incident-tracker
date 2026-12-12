// An Error carrying an HTTP status and, optionally, field-level details in the same
// [{ field, message }] shape the validate middleware produces. The error handler sends
// `details` as-is when it is set.
export function httpError(status, message, details) {
  const err = new Error(message);
  err.status = status;
  if (details !== undefined) err.details = details;
  return err;
}
