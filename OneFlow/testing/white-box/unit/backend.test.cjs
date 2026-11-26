const assert = require('node:assert/strict');
const { test } = require('node:test');
const { requireAdmin } = require('../../../server/src/middleware/auth');
const { signup } = require('../../../server/src/controllers/auth.controller');
const { createProject } = require('../../../server/src/controllers/project.controller');
const { createTask } = require('../../../server/src/controllers/task.controller');
const { createTimesheet } = require('../../../server/src/controllers/timesheet.controller');

function response() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('admin middleware passes an admin request to the next handler', (t) => {
  const next = t.mock.fn();
  requireAdmin({ user: { role: 'admin' } }, response(), next);
  assert.equal(next.mock.callCount(), 1);
});

test('admin middleware rejects a team member', (t) => {
  const next = t.mock.fn();
  const res = response();
  requireAdmin({ user: { role: 'team_member' } }, res, next);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.message, 'Admin access required');
  assert.equal(next.mock.callCount(), 0);
});

test('signup rejects an invalid email address', async (t) => {
  t.mock.method(console, 'log', () => {});
  const res = response();
  const body = { firstName: 'Unit', lastName: 'Test', email: 'invalid-email', password: 'example-only' };
  await signup({ body }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, 'Invalid email format');
});

test('project creation requires a deadline', async () => {
  const res = response();
  await createProject({ body: { name: 'Sample project', assigned_user: 'Unit Test' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

test('task creation requires an assignee', async () => {
  const res = response();
  await createTask({ body: { project_id: 1, title: 'Sample task' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

test('timesheet creation rejects entries longer than 24 hours', async () => {
  const res = response();
  const body = { projectId: 1, taskId: 1, hours: 25, date: '2026-01-15' };
  await createTimesheet({ body, user: { id: 1 } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, 'Hours must be between 0 and 24');
});
