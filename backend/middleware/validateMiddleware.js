/**
 * Create Express middleware that validates req.body or req.query using a Zod schema.
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return res.status(400).json({
        message: 'Validation failed.',
        details,
      });
    }
    req[source] = parsed.data;
    return next();
  };
}

module.exports = { validate };
