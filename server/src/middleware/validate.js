// Validates parts of the request against zod schemas. Parsed (trimmed, coerced, defaulted) values go
// on req.validated; req.query is a read-only getter in Express 5, so nothing is written back to req.

function toDetails(issues) {
  return issues.flatMap((issue) => {
    // Strict objects report unknown keys as one issue with an empty path; list each key as its own field.
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: [...issue.path, key].join('.'),
        message: `Unknown field "${key}"`,
      }));
    }
    return [{ field: issue.path.join('.'), message: issue.message }];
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
        details.push(...toDetails(result.error.issues));
      }
    }

    if (details.length > 0) {
      return res.status(400).json({ error: { message: 'Validation failed', details } });
    }

    req.validated = validated;
    next();
  };
}
