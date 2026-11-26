const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { test } = require('node:test');
const { useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend({ signIn: false });
const fields = { firstName: 'Test', lastName: 'Account', email: 'validation@example.invalid' };

test('Signup rejects a five-character password without saving the account', async () => {
  const { api, pool } = fixture;
  const response = await api('/auth/signup', { method: 'POST', status: 400, body: { ...fields, password: 'short' } });
  assert.equal(response.message, 'Password must be at least 6 characters');
  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [fields.email]);
  assert.deepEqual(rows, []);
});

test('Signup accepts six-character passwords and normalizes the email address', async () => {
  const email = 'Case-Fold@EXAMPLE.INVALID';
  const body = { ...fields, email, password: randomBytes(3).toString('hex') };
  const { user } = await fixture.api('/auth/signup', { method: 'POST', status: 201, body });
  assert.equal(user.email, email.toLowerCase());
  const duplicate = await fixture.api('/auth/signup', {
    method: 'POST', status: 400, body: { ...body, email: email.toLowerCase() },
  });
  assert.equal(duplicate.message, 'User already exists');
});
