const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { createMemberSession, requestJson, startTestBackend } = require('../../support/isolated-backend.cjs');

let api;
let member;
let backend;

before(async () => {
  backend = await startTestBackend();
  member = await createMemberSession(backend);
  api = (route, options) => requestJson(`${backend.url}/api${route}`, { token: member.token, ...options });
});
after(async () => backend?.close());

async function newProject() {
  const { project } = await api('/projects', {
    method: 'POST', status: 201,
    body: { name: 'Lifecycle project', assigned_user: member.name, deadline: '2027-01-15' },
  });
  return project;
}

async function newTask() {
  const project = await newProject();
  const { task } = await api('/tasks', {
    method: 'POST', status: 201,
    body: { project_id: project.id, title: 'Lifecycle task', assigned_user: member.name },
  });
  return { task, project };
}

test('A created task starts new and is counted as incomplete', async () => {
  const { task, project } = await newTask();
  assert.equal(task.status, 'new');
  assert.deepEqual(await api(`/dashboard/projects/${project.id}/task-counts`), { totalTasks: 1, completedTasks: 0 });
});

test('A task can be blocked and resumed without losing progress', async () => {
  const { task } = await newTask();
  const route = `/tasks/${task.id}`;
  await api(route, { method: 'PUT', body: { status: 'in_progress', progress: 35 } });
  const blocked = await api(route, { method: 'PUT', body: { status: 'blocked' } });
  assert.equal(blocked.task.status, 'blocked');
  await api(route, { method: 'PUT', body: { status: 'in_progress' } });
  const resumed = await api(route);
  assert.deepEqual([resumed.task.status, resumed.task.progress], ['in_progress', 35]);
});

test('Completing a task twice counts as one completion', async () => {
  const { task, project } = await newTask();
  const route = `/tasks/${task.id}/complete`;
  const completed = await api(route, { method: 'PATCH' });
  assert.equal(completed.task.status, 'done');
  await api(route, { method: 'PATCH' });
  assert.deepEqual(await api(`/dashboard/projects/${project.id}/task-counts`), { totalTasks: 1, completedTasks: 1 });
});

test('Completing and reopening a project changes the active count', async () => {
  const { activeProjects: before } = await api('/dashboard/stats');
  const project = await newProject();
  const route = `/projects/${project.id}`;
  assert.equal((await api('/dashboard/stats')).activeProjects, before + 1);
  await api(route, { method: 'PUT', body: { status: 'completed' } });
  assert.equal((await api('/dashboard/stats')).activeProjects, before);
  await api(route, { method: 'PUT', body: { status: 'in_progress' } });
  assert.equal((await api('/dashboard/stats')).activeProjects, before + 1);
});

test('Deleting a task removes it from the project and makes reads return 404', async () => {
  const { task, project } = await newTask();
  const route = `/tasks/${task.id}`;
  await api(route, { method: 'DELETE' });
  await api(route, { status: 404 });
  assert.deepEqual(await api(`/dashboard/projects/${project.id}/task-counts`), { totalTasks: 0, completedTasks: 0 });
});

test('Updating a deleted task returns HTTP 404', async () => {
  const { task } = await newTask();
  const route = `/tasks/${task.id}`;
  await api(route, { method: 'DELETE' });
  await api(route, { method: 'PUT', status: 404, body: { status: 'in_progress' } });
});
