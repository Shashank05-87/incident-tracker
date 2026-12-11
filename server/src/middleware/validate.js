// Validates parts of the request against zod schemas. Parsed (trimmed, coerced, defaulted) values go
// on req.validated; req.query is a read-only getter in Express 5, so nothing is written back to req.

// `part` is "body", "query" or "params"; root-level issues (empty path) are reported under it,
// so a detail never has an empty field name.
function toDetails(issues, part) {
  const fieldName = (path) => (path.length > 0 ? path.join('.') : part);

  return issues.flatMap((issue) => {
    // Strict objects report unknown keys as one issue with an empty path; list each key as its own field.
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: fieldName([...issue.path, key]),
        message: `Unknown field "${key}"`,
      }));
    }
    return [{ field: fieldName(issue.path), message: issue.message }];
  });
}

export function validate(schemas) {
  return function validateRequest(req, res, next) {
    const validated = {};
    const details = [];

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (result.success) {
        validated[part] = result.data;
      } else {
        details.push(...toDetails(result.error.issues, part));
      }
    }

    if (details.length > 0) {
      return res.status(400).json({ error: { message: 'Validation failed', details } });
    }

    req.validated = validated;
    next();
  };
}
