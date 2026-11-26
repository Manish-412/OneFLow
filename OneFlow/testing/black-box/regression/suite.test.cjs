const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const { seedProject, seedTask, useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend();
let projectId;
let taskId;

before(async () => {
  projectId = await seedProject(fixture.pool, 'Regression project');
  taskId = await seedTask(fixture.pool, projectId, 'Regression task');
});

async function logTime() {
  const { timesheet } = await fixture.api('/timesheets', {
    method: 'POST', status: 201, body: { projectId, taskId, date: '2026-01-15', hours: 2.5, billable: true },
  });
  return timesheet;
}

test('Editing billable to false preserves the existing timesheet hours and date', async () => {
  const entry = await logTime();
  const { timesheet } = await fixture.api(`/timesheets/${entry.id}`, { method: 'PUT', body: { billable: false } });
  assert.deepEqual([timesheet.billable, timesheet.hours, timesheet.date], [false, entry.hours, entry.date]);
});

test('A rejected timesheet edit leaves the stored hours unchanged', async () => {
  const entry = await logTime();
  await fixture.api(`/timesheets/${entry.id}`, { method: 'PUT', body: { hours: 0 }, status: 400 });
  const { timesheets } = await fixture.api(`/timesheets/project/${projectId}`);
  assert.equal(timesheets.find(row => row.id === entry.id).hours, entry.hours);
});

test('A repeated timesheet deletion returns 404 and the entry stays removed', async () => {
  const entry = await logTime();
  await fixture.api(`/timesheets/${entry.id}`, { method: 'DELETE' });
  await fixture.api(`/timesheets/${entry.id}`, { method: 'DELETE', status: 404 });
  const { timesheets } = await fixture.api(`/timesheets/task/${taskId}`);
  assert.ok(timesheets.every(row => row.id !== entry.id));
});
