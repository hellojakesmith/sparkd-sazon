/**
 * Structured, Claude-friendly tool errors: a stable code, a plain message
 * naming the field/ingredient at fault, and machine-readable details.
 * Service-layer httpErrors are converted, never leaked as stack traces.
 */
class ToolError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

const notFound = (what, id) =>
  new ToolError('not_found', `${what} not found: ${id}`, { field: 'id', id: String(id) });

const invalid = (message, details = {}) => new ToolError('invalid_input', message, details);

function toToolError(err) {
  if (err instanceof ToolError) return err;
  if (err && err.statusCode === 404) return new ToolError('not_found', err.message);
  if (err && err.statusCode === 400) return new ToolError('invalid_input', err.message);
  if (err && err.code === 11000) {
    return new ToolError('conflict', 'That record already exists (unique field conflict).', {
      fields: Object.keys(err.keyPattern || {}),
    });
  }
  return null; // caller decides: unexpected errors are not echoed verbatim
}

const errorPayload = (err) => ({
  error: { code: err.code, message: err.message, ...err.details },
});

module.exports = { ToolError, notFound, invalid, toToolError, errorPayload };
