// Turns an ApiError into what a form displays: messages keyed by input name, plus one form-level message.

/**
 * `knownFields` are the input names the form shows. A 400 whose `details` is an array of
 * { field, message } puts each message under its field; details for fields the form has no input for
 * (e.g. "body", an unknown key) are joined into `message`. Any other error (409, 404, network…) becomes
 * `message`, which is the server's own message.
 *
 * @returns {{ fields: Record<string, string>, message: string | null }}
 */
export function toFieldErrors(error, knownFields = []) {
  const fields = {};
  const leftovers = [];

  if (error?.status === 400 && Array.isArray(error.details)) {
    for (const detail of error.details) {
      const field = detail?.field;
      const text = detail?.message || 'Invalid value';
      if (field && knownFields.includes(field)) {
        if (!fields[field]) fields[field] = text;
      } else {
        leftovers.push(field && field !== 'body' ? `${field}: ${text}` : text);
      }
    }
    const hasFieldErrors = Object.keys(fields).length > 0;
    const message = leftovers.length > 0 ? leftovers.join('; ') : hasFieldErrors ? null : error.message;
    return { fields, message };
  }

  return { fields, message: error?.message || 'Something went wrong' };
}

/** Copies `values` without blank strings (after trimming), so optional fields are left out of a request. */
export function withoutBlanks(values) {
  return Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
      .filter(([, value]) => value !== '' && value !== undefined && value !== null),
  );
}
