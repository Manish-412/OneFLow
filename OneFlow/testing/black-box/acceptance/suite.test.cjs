const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const { useTestBackend } = require('../../support/fixtures.cjs');
const { createMemberSession } = require('../../support/isolated-backend.cjs');

const fixture = useTestBackend();
let admin;
let pendingId;

before(async () => {
  admin = await createMemberSession(fixture, { email: 'admin@example.invalid', role: 'admin', name: 'Fixture Admin' });
  await fixture.pool.query(`
    INSERT INTO users (name, email, password_hash, role, approval_status) VALUES
      ('Approved Manager', 'manager@example.invalid', 'unused', 'project_manager', 'approved'),
      ('Approved Finance', 'finance@example.invalid', 'unused', 'finance', 'approved')
  `);
  const { rows: [pending] } = await fixture.pool.query(`
    INSERT INTO users (name, email, password_hash, role, approval_status)
    VALUES ('Pending Manager', 'pending@example.invalid', 'unused', 'project_manager', 'pending') RETURNING id
  `);
  pendingId = pending.id;
});

test('Project assignment lists approved accounts in the requested roles', async () => {
  const { users } = await fixture.api('/admin/users?role=project_manager,admin');
  assert.deepEqual(users.map(user => user.name), ['Approved Manager', 'Fixture Admin']);
});

test('The administrator sees pending accounts in the approval queue', async () => {
  const { pendingUsers } = await fixture.api('/admin/pending-users', { token: admin.token });
  assert.deepEqual(pendingUsers.map(user => user.id), [pendingId]);
});

test('An administrator can approve an account through the admin status endpoint', async () => {
  const { user } = await fixture.api('/admin/update-status', {
    method: 'POST', token: admin.token, body: { userId: pendingId, status: 'approved' },
  });
  assert.equal(user.approval_status, 'approved');
});
