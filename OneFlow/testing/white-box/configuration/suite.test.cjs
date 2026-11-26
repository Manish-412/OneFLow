const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { before, test } = require('node:test');
const dotenv = require('../../../server/node_modules/dotenv');

const root = path.resolve(__dirname, '../../..');
let settings;

before(async () => {
  settings = dotenv.parse(await readFile(path.join(root, 'server/.env')));
});

test('The frontend proxy matches the backend port in the local configuration', async () => {
  const { proxy } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const proxyUrl = new URL(proxy);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(proxyUrl.hostname));
  assert.equal(proxyUrl.port, settings.PORT || '5000');
});

test('Local database connection settings include a loopback host, valid port, database, and username', () => {
  assert.ok(['localhost', '127.0.0.1', '::1'].includes(settings.DB_HOST), 'DB_HOST should point to local PostgreSQL');
  assert.ok(/^\d+$/.test(settings.DB_PORT), 'DB_PORT needs an integer');
  assert.ok(Number(settings.DB_PORT) >= 1 && Number(settings.DB_PORT) <= 65535, 'DB_PORT is outside the TCP port range');
  assert.ok(settings.DB_NAME?.trim(), 'DB_NAME is missing');
  assert.ok(settings.DB_USER?.trim(), 'DB_USER is missing');
});

test('Local configuration includes a signing secret without printing its value', () => {
  assert.ok(Boolean(settings.JWT_SECRET?.trim()), 'JWT_SECRET is missing');
});
