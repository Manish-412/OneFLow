const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const { useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend();
let primary;
let secondary;

async function createWork(name, hours) {
  const { api, member } = fixture;
  const { project } = await api('/projects', {
    method: 'POST', status: 201,
    body: { name, assigned_user: member.name, deadline: '2027-01-15' },
  });
  const { task } = await api('/tasks', {
    method: 'POST', status: 201,
    body: { title: `${name} task`, project_id: project.id, assigned_user: member.name },
  });
  const { timesheet } = await api('/timesheets', {
    method: 'POST', status: 201,
    body: { taskId: task.id, projectId: project.id, hours, date: '2026-01-15' },
  });
  return { project, task, timesheet };
}

before(async () => {
  primary = await createWork('Primary project', 2);
  secondary = await createWork('Secondary project', 3);
});

test('Project and task views retrieve work logged through the API', async () => {
  const { api, member } = fixture;
  const { timesheets: byTask } = await api(`/timesheets/task/${primary.task.id}`);
  const { timesheets: byProject } = await api(`/timesheets/project/${primary.project.id}`);
  assert.deepEqual(byTask.map(row => [row.id, row.employee, Number(row.hours)]), [[primary.timesheet.id, member.name, 2]]);
  assert.equal(byProject[0].task_title, primary.task.title);
  assert.equal(byProject[0].task_id, primary.task.id);
});

test('Project-scoped task and timesheet views keep the two projects separate', async () => {
  const { api } = fixture;
  const { tasks } = await api(`/tasks/project/${secondary.project.id}`);
  const { timesheets } = await api(`/timesheets/project/${secondary.project.id}`);
  assert.deepEqual(tasks.map(task => task.id), [secondary.task.id]);
  assert.deepEqual(timesheets.map(entry => entry.id), [secondary.timesheet.id]);
});
