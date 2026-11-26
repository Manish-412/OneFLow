const assert = require('node:assert/strict');
const { test } = require('node:test');
const { useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend();

test('A profile name in Devanagari round-trips through profile and team APIs', async () => {
  const firstName = 'मनीष';
  const lastName = 'शाह';
  const { user } = await fixture.api('/auth/update-profile', { method: 'PUT', body: { firstName, lastName } });
  assert.equal(user.name, `${firstName} ${lastName}`);
  const { users } = await fixture.api('/auth/users');
  const profile = users.find(entry => entry.id === fixture.member.id);
  assert.deepEqual([profile.first_name, profile.last_name], [firstName, lastName]);
});

test('Project names, mixed-script notes, and Unicode tags are returned intact', async () => {
  const name = 'काठमाडौं – 東京';
  const description = 'Révision – ميزانية';
  const tags = ['प्रगति', '設計', 'café'];
  const { project: created } = await fixture.api('/projects', {
    method: 'POST', status: 201,
    body: { name, description, tags, assigned_user: fixture.member.name, deadline: '2027-01-15' },
  });
  const { project: stored } = await fixture.api(`/projects/${created.id}`);
  assert.deepEqual([stored.name, stored.description, stored.tags], [name, description, tags]);
});
