const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:net');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const bcrypt = require('../../server/node_modules/bcryptjs');
const dotenv = require('../../server/node_modules/dotenv');
const { Pool } = require('../../server/node_modules/pg');

const root = path.resolve(__dirname, '../..');

async function requestJson(url, { status = 200, token, method = 'GET', body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, status, `${method} ${new URL(url).pathname}`);
  return response.json();
}

async function startTestBackend() {
  const envFile = await readFile(path.join(root, 'server/.env'));
  const env = { ...dotenv.parse(envFile), ...process.env };
  assert.ok(['localhost', '127.0.0.1', '::1'].includes(env.DB_HOST), 'Use a local PostgreSQL host for integration tests');

  const schema = `oneflow_test_${randomBytes(12).toString('hex')}`;
  const pgOptions = `-c search_path=${schema}`;
  const pool = new Pool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    options: pgOptions,
    connectionTimeoutMillis: 3000,
  });
  let schemaCreated = false;
  let backend;
  let backendClosed;
  async function close() {
    try {
      if (backend) {
        backend.kill();
        await backendClosed;
      }
      if (schemaCreated) await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await pool.end();
    }
  }

  try {
    await pool.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    await pool.query(await readFile(path.join(root, 'server/src/db/schema.sql'), 'utf8'));

    const socket = createServer();
    socket.listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const { port } = socket.address();
    const socketClosed = once(socket, 'close');
    socket.close();
    await socketClosed;

    let startupError;
    let stderr = '';
    const url = `http://127.0.0.1:${port}`;
    backend = spawn(process.execPath, ['server/src/index.js'], {
      cwd: root,
      env: { ...env, PORT: String(port), PGOPTIONS: pgOptions, JWT_SECRET: randomBytes(32).toString('hex') },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    backendClosed = new Promise(resolve => backend.once('close', resolve));
    backend.once('error', error => { startupError = error; });
    backend.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-1600); });

    const deadline = Date.now() + 5000;
    while (Date.now() < deadline && backend.exitCode === null && backend.signalCode === null && !startupError) {
      const health = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
      if (health?.ok) {
        assert.deepEqual(await health.json(), { status: 'ok' });
        return { pool, url, close };
      }
      await delay(100);
    }
    assert.fail(`Test API did not start. ${startupError?.message || stderr.trim()}`);
  } catch (error) {
    await close();
    throw error;
  }
}

async function createMemberSession({ pool, url }, {
  email = 'terminal-test@example.invalid', role = 'team_member', name = 'Terminal Test Member',
} = {}) {
  const password = randomBytes(16).toString('hex');
  const { rows: [user] } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, approval_status)
     VALUES ($1, $2, $3, $4, 'approved') RETURNING id`,
    [name, email, await bcrypt.hash(password, 4), role],
  );
  const { token } = await requestJson(`${url}/api/auth/login`, {
    method: 'POST', body: { email, password },
  });
  assert.ok(token);
  return { id: user.id, name, token };
}

module.exports = { createMemberSession, requestJson, startTestBackend };
