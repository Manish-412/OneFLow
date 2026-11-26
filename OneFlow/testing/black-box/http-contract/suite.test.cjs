const assert = require('node:assert/strict');
const { test } = require('node:test');
const { useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend();

test('The health endpoint advertises JSON and returns the readiness document', async () => {
  const response = await fetch(`${fixture.url}/health`, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('The missing-project response has a 404 status and a JSON error body', async () => {
  const response = await fetch(`${fixture.url}/api/projects/0`, {
    headers: { Authorization: `Bearer ${fixture.member.token}` }, signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await response.json(), { success: false, message: 'Project not found' });
});

test('The task collection responds to a signed-out client with the documented error shape', async () => {
  const response = await fixture.api('/tasks', { token: undefined, status: 401 });
  assert.deepEqual(response, { success: false, message: 'No token provided' });
});
