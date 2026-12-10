const path = require('path');
const dotenv = require('dotenv');

/**
 * ONE .env at the repo root, loaded the same regardless of cwd (server,
 * seeds, scripts, MCP stdio). Vite reads the same root file and only ever
 * exposes VITE_-prefixed names to the browser, so unprefixed secrets here
 * (Mongo, JWT, Stripe secret, AI) never reach the frontend bundle.
 *
 * Precedence: real shell/dashboard env > root .env > legacy backend/.env.
 * dotenv never overrides an already-set value, so loading root first makes
 * root win; a leftover backend/.env only fills gaps until it is deleted.
 * On Vercel neither file exists and dashboard env is used as-is.
 */
function loadEnv({ rootEnv, legacyEnv } = {}) {
  dotenv.config({ path: rootEnv || path.resolve(__dirname, '../../../.env') });
  dotenv.config({ path: legacyEnv || path.resolve(__dirname, '../../.env') });
}
loadEnv();
module.exports = loadEnv;
