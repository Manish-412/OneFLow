const assert = require('node:assert/strict');
const { test } = require('node:test');
const { seedProject, seedTask, useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend();

test('Parallel task creation writes one distinct record per successful request', async () => {
  const { api, pool, member } = fixture;
  const projectId = await seedProject(pool, 'Concurrent project');
  const titles = ['Design', 'Implement', 'Review', 'Release'];
  const responses = await Promise.all(titles.map(title => api('/tasks', {
    method: 'POST', status: 201, body: { title, project_id: projectId, assigned_user: member.name },
  })));
  assert.equal(new Set(responses.map(result => result.task.id)).size, titles.length);
  const { tasks } = await api(`/tasks/project/${projectId}`);
  assert.deepEqual(tasks.map(task => task.title).sort(), titles.toSorted());
});

test('Parallel partial edits to distinct task fields preserve both changes', async () => {
  const { api, pool } = fixture;
  const projectId = await seedProject(pool, 'Concurrent edits');
  const taskId = await seedTask(pool, projectId, 'Initial task');
  const route = `/tasks/${taskId}`;
  await Promise.all([
    api(route, { method: 'PUT', body: { title: 'Renamed task' } }),
    api(route, { method: 'PUT', body: { progress: 41 } }),
  ]);
  const { task } = await api(route);
  assert.deepEqual([task.title, task.progress], ['Renamed task', 41]);
});
