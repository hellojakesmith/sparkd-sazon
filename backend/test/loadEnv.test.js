const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
test('one root .env: shell > root > legacy backend, regardless of cwd', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sazon-env-'));
  fs.writeFileSync(path.join(dir, 'root.env'), 'SAZON_T_ROOT=root\nSAZON_T_BOTH=root\nSAZON_T_SHELL=root\n');
  fs.writeFileSync(path.join(dir, 'legacy.env'), 'SAZON_T_BOTH=legacy\nSAZON_T_LEGACY=legacy\n');
  process.env.SAZON_T_SHELL = 'shell';
  const cwd = process.cwd(); process.chdir(os.tmpdir());
  try {
    require('../src/config/loadEnv')({ rootEnv: path.join(dir, 'root.env'), legacyEnv: path.join(dir, 'legacy.env') });
  } finally { process.chdir(cwd); }
  assert.equal(process.env.SAZON_T_SHELL, 'shell');
  assert.equal(process.env.SAZON_T_BOTH, 'root');
  assert.equal(process.env.SAZON_T_LEGACY, 'legacy');
  for (const k of Object.keys(process.env)) if (k.startsWith('SAZON_T_')) delete process.env[k];
});
