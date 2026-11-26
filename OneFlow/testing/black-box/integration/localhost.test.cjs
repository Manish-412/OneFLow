const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { test } = require('node:test');
const bcrypt = require('../../../server/node_modules/bcryptjs');
const { requestJson, startTestBackend } = require('../../support/isolated-backend.cjs');

const frontendUrl = 'http://localhost:3000';

test('localhost serves the login page and forwards API requests', async () => {
  const page = await fetch(`${frontendUrl}/login`, {
    headers: { Accept: 'text/html' },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<title>OneFlow<\/title>/);
  const response = await requestJson(`${frontendUrl}/api/projects`, { status: 401 });
  assert.equal(response.message, 'No token provided');
});

test('API workflows against an isolated PostgreSQL schema', { timeout: 25000 }, async (t) => {
  const { pool, url, close } = await startTestBackend();
  t.after(close);
  const api = (route, options) => requestJson(`${url}/api${route}`, options);
  const admin = { email: 'admin@example.invalid', password: randomBytes(16).toString('hex') };
  const member = { email: 'member@example.invalid', password: randomBytes(16).toString('hex') };
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, approval_status)
      VALUES ('Test Admin', $1, $2, 'admin', 'approved')`,
    [admin.email, await bcrypt.hash(admin.password, 10)],
  );

  let memberToken;
  await t.test('signup waits for approval and admin approval enables login', async (t) => {
    const signup = await api('/auth/signup', {
      method: 'POST', status: 201,
      body: { firstName: 'Test', lastName: 'Member', ...member },
    });
    assert.equal(signup.user.approval_status, 'pending');
    const pending = await api('/auth/login', { method: 'POST', status: 403, body: member });
    assert.equal(pending.message, 'Account pending approval');

    await t.test('pending-approval screen can poll account status', {
      todo: 'The frontend calls an endpoint that the API does not register',
    }, async () => {
      const status = await api('/auth/check-approval', { token: signup.token });
      assert.equal(status.status, 'pending');
    });

    const { token: adminToken } = await api('/auth/login', { method: 'POST', body: admin });
    const approval = await api('/auth/update-approval', {
      method: 'POST', token: adminToken,
      body: { userId: signup.user.id, status: 'approved' },
    });
    assert.equal(approval.user.approval_status, 'approved');
    const login = await api('/auth/login', { method: 'POST', body: member });
    assert.equal(login.user.approvalStatus, 'approved');
    assert.ok(login.token);
    memberToken = login.token;
  });

  await t.test('projects, completed tasks, and logged time appear in dashboard totals', {
    skip: !memberToken && 'Account approval must pass before this workflow can run',
  }, async () => {
    const { project } = await api('/projects', {
      method: 'POST', status: 201, token: memberToken,
      body: { name: 'Integration project', assigned_user: 'Test Member', deadline: '2027-01-15' },
    });
    const { task } = await api('/tasks', {
      method: 'POST', status: 201, token: memberToken,
      body: { project_id: project.id, title: 'Integration task', assigned_user: 'Test Member' },
    });
    const completion = await api(`/tasks/${task.id}/complete`, { method: 'PATCH', token: memberToken });
    assert.equal(completion.task.status, 'done');
    const { timesheet } = await api('/timesheets', {
      method: 'POST', status: 201, token: memberToken,
      body: { projectId: project.id, taskId: task.id, hours: 2, date: '2027-01-15' },
    });
    assert.equal(Number(timesheet.hours), 2);
    assert.deepEqual(await api('/dashboard/stats', { token: memberToken }), {
      activeProjects: 1,
      hoursLogged: 2,
      completedTasks: 1,
      pendingTasks: 0,
    });
  });
});
