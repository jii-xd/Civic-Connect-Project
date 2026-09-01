/**
 * Zod-based request validation middleware factory.
 *
 * Usage:
 *   router.post('/foo', validate(myZodSchema), handler);
 *   router.get('/bar', validate(querySchema, 'query'), handler);
 */
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const issues = result.error.issues.map(
        (i) => `${i.path.join('.') || source}: ${i.message}`,
      );
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation failed',
          code: 'VALIDATION_ERROR',
          details: issues,
        },
      });
    }
    // Replace the parsed data so handlers get coerced/default values.
    req[source] = result.data;
    return next();
  };
}
