/**
 * Boot-time environment validation. The server refuses to listen with a
 * missing database or JWT secret instead of failing the first request
 * with a cryptic driver/JWT error.
 */
const REQUIRED = ['MONGODB_URI', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];

function validateEnv(env = process.env) {
  const missing = REQUIRED.filter((key) => !String(env[key] || '').trim());
  if (missing.length) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. `
      + 'Copy backend/.env.example to backend/.env and fill them in (see README).'
    );
  }
  if (!/^mongodb(\+srv)?:\/\//.test(String(env.MONGODB_URI))) {
    throw new Error('MONGODB_URI must be a mongodb:// or mongodb+srv:// connection string.');
  }
  return true;
}

/**
 * CORS_ORIGIN is a comma-separated allowlist (the web app origin(s)).
 * Unset = local dev only, never reflect-everything.
 */
function corsOrigins(env = process.env) {
  const listed = String(env.CORS_ORIGIN || '')
    .split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  return listed.length ? listed : ['http://localhost:5173', 'http://127.0.0.1:5173'];
}

module.exports = { validateEnv, corsOrigins, REQUIRED };
