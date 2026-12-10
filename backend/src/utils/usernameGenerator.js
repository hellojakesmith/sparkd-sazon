/**
 * Username generator — produces handles in the format:
 *
 *   adjective-surname-a1b2c
 *
 * where:
 *   adjective-surname  is picked from the local word lists below
 *   a1b2c              is a short random base36 hash suffix
 *
 * Example outputs: clever-poincare-a9k3z, epic-curie-0f2md
 */

const crypto = require('crypto');

// ─── Local word lists (no AI call: login/register must never wait on a
// network provider, let alone one with no timeout) ─────────────────────────

const ADJECTIVES = [
  'able', 'agile', 'amber', 'atomic', 'azure', 'blazing', 'bold', 'brave',
  'bright', 'calm', 'clever', 'cobalt', 'cosmic', 'crisp', 'daring', 'deft',
  'dynamic', 'eager', 'electric', 'epic', 'ethereal', 'fearless', 'fierce',
  'fiery', 'fluid', 'focused', 'galactic', 'glowing', 'golden', 'graceful',
  'grand', 'happy', 'heroic', 'hyper', 'iconic', 'infinite', 'inventive',
  'jade', 'jolly', 'keen', 'kinetic', 'laser', 'legendary', 'lively',
  'luminous', 'magnetic', 'majestic', 'mega', 'mighty', 'nimble', 'noble',
  'optimal', 'orbital', 'playful', 'polar', 'prime', 'quantum', 'quick',
  'radiant', 'rapid', 'rising', 'serene', 'shining', 'silver', 'sleek',
  'smart', 'soaring', 'solar', 'sonic', 'stellar', 'super', 'swift',
  'tidal', 'timeless', 'turbo', 'ultra', 'valiant', 'vibrant', 'vivid',
  'wandering', 'warm', 'wild', 'wise', 'zappy', 'zealous', 'zesty',
];

const SURNAMES = [
  'ada', 'agnesi', 'ampere', 'archimedes', 'babbage', 'bernoulli', 'bohr',
  'boole', 'brahe', 'cantor', 'carnot', 'celsius', 'copernicus', 'curie',
  'darwin', 'descartes', 'dirac', 'einstein', 'euler', 'faraday', 'fermat',
  'fermi', 'feynman', 'fibonacci', 'fourier', 'franklin', 'gauss', 'galileo',
  'germain', 'gibbs', 'godel', 'herschel', 'hertz', 'hilbert', 'hopper',
  'hubble', 'hypatia', 'joule', 'kelvin', 'kepler', 'knuth', 'kolmogorov',
  'lagrange', 'laplace', 'lavoisier', 'leibniz', 'lovelace', 'mach',
  'maxwell', 'meitner', 'mendel', 'mendeleev', 'newton', 'noether', 'ohm',
  'pascal', 'pasteur', 'pauli', 'planck', 'poincare', 'poisson', 'ptolemy',
  'pythagoras', 'ramanujan', 'riemann', 'rutherford', 'sagan', 'schrodinger',
  'shannon', 'tesla', 'turing', 'volta', 'von-neumann', 'watson', 'watt',
  'yukawa', 'zagier',
];

function fallbackBase() {
  const adj  = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const name = SURNAMES[Math.floor(Math.random() * SURNAMES.length)];
  return `${adj}-${name}`;
}

/**
 * Generate a short random base36 hash-like suffix.
 * e.g. "a9k3z", "0f2md"
 */
function randomHash(length = 5) {
  let value = '';

  while (value.length < length) {
    const chunk = crypto.randomBytes(4).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '');
    value += chunk;
  }

  return value.slice(0, length);
}

function buildCandidate(base) {
  return `${base}-${randomHash(5)}`;
}

async function usernameExists(UserModel, username) {
  if (!UserModel?.exists) {
    return false;
  }
  const found = await UserModel.exists({ username });
  return Boolean(found);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Generate a unique username:
 *   {local-base}-{short-random-hash}
 *
 * Example: clever-poincare-a9k3z
 *
 * If a User model is provided, we proactively check for collisions to keep
 * registration/backfill resilient as username volume grows.
 *
 * @param {import('mongoose').Model} [UserModel]
 * @returns {Promise<string>}
 */
async function generateUniqueUsername(UserModel) {
  const attempts = 8;

  for (let i = 0; i < attempts; i += 1) {
    const candidate = buildCandidate(fallbackBase());
    const taken = await usernameExists(UserModel, candidate);
    if (!taken) {
      return candidate;
    }
  }

  // Keep minting fresh local candidates until we find one.
  // This path should be extremely rare.
  while (true) {
    const candidate = buildCandidate(fallbackBase());
    const taken = await usernameExists(UserModel, candidate);
    if (!taken) {
      return candidate;
    }
  }
}

module.exports = { generateUniqueUsername };
