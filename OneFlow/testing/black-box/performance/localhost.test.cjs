const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { after, before, test } = require('node:test');
const { createMemberSession, requestJson, startTestBackend } = require('../../support/isolated-backend.cjs');

const projectCount = 40;
const requestCount = 40;
const parallelRequests = 5;
const p95LimitMs = 500;
let readApi;
let backend;

before(async () => {
  backend = await startTestBackend();
  const { pool, url } = backend;
  const { token } = await createMemberSession(backend);
  await pool.query(
    `INSERT INTO projects (name) SELECT 'Performance project ' || n FROM generate_series(1, $1) AS n`,
    [projectCount],
  );
  await pool.query(`
    INSERT INTO tasks (project_id, title, status)
    SELECT projects.id, 'Performance task ' || n, CASE WHEN n = 1 THEN 'done' ELSE 'new' END
    FROM projects CROSS JOIN generate_series(1, 3) AS n
  `);
  readApi = route => requestJson(`${url}/api${route}`, { token });
});
after(async () => backend?.close());

async function measure(t, route, verify) {
  for (let i = 0; i < 5; i++) verify(await readApi(route));

  const durations = [];
  for (let sent = 0; sent < requestCount; sent += parallelRequests) {
    const batch = Array.from({ length: parallelRequests }, async () => {
      const start = performance.now();
      const response = await readApi(route);
      durations.push(performance.now() - start);
      verify(response);
    });
    await Promise.all(batch);
  }

  durations.sort((a, b) => a - b);
  const percentile = fraction => durations[Math.ceil(durations.length * fraction) - 1];
  const p95 = percentile(0.95);
  t.diagnostic(`${route} | ${durations.length} requests | ${parallelRequests} at a time | ` +
    `p50 ${percentile(0.5).toFixed(2)} ms | p95 ${p95.toFixed(2)} ms | max ${durations.at(-1).toFixed(2)} ms`);
  assert.equal(durations.length, requestCount);
  assert.ok(p95 <= p95LimitMs, `${route} p95 exceeded ${p95LimitMs} ms`);
}

test('Project list serves 40 concurrent-batch reads within the local latency budget', async t => {
  await measure(t, '/projects', body => assert.equal(body.projects.length, projectCount));
});

test('Dashboard totals serve 40 concurrent-batch reads within the local latency budget', async t => {
  await measure(t, '/dashboard/stats', body => assert.deepEqual(body, {
    activeProjects: projectCount, hoursLogged: 0, completedTasks: projectCount, pendingTasks: projectCount * 2,
  }));
});
