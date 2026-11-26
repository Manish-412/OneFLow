const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { createMemberSession, requestJson, startTestBackend } = require('../support/isolated-backend.cjs');

let api;
let draft;
let backend;

before(async () => {
  backend = await startTestBackend();
  const member = await createMemberSession(backend);
  const { pool, url } = backend;
  const { rows: [project] } = await pool.query("INSERT INTO projects (name) VALUES ('Boundary project') RETURNING id");
  const { rows: [task] } = await pool.query(
    "INSERT INTO tasks (project_id, title) VALUES ($1, 'Boundary task') RETURNING id", [project.id],
  );
  draft = { projectId: project.id, taskId: task.id, date: '2026-01-15' };
  api = options => requestJson(`${url}/api/timesheets`, { token: member.token, ...options });
});
after(async () => backend?.close());

for (const { hours, status, label } of [
  { hours: -0.01, status: 400, label: 'rejects -0.01 hours below the lower boundary' },
  { hours: 0, status: 400, label: 'rejects 0 hours at the excluded lower boundary' },
  { hours: 0.01, status: 201, label: 'accepts 0.01 hours at the smallest positive stored value' },
  { hours: 12, status: 201, label: 'accepts 12 hours from the valid equivalence class' },
  { hours: 23.99, status: 201, label: 'accepts 23.99 hours just below the upper boundary' },
  { hours: 24, status: 201, label: 'accepts 24 hours at the included upper boundary' },
  { hours: 24.01, status: 400, label: 'rejects 24.01 hours above the upper boundary' },
  { hours: undefined, status: 400, label: 'rejects a missing hours field' },
]) {
  test(`Timesheet API ${label}`, async () => {
    const result = await api({ method: 'POST', status, body: { ...draft, hours } });
    if (status === 201) assert.equal(Number(result.timesheet.hours), hours);
    else assert.equal(typeof result.message, 'string');
  });
}

test('Timesheet API rejects an invalid calendar date with HTTP 400', async () => {
  await api({ method: 'POST', status: 400, body: { ...draft, hours: 1, date: '2026-02-30' } });
});
