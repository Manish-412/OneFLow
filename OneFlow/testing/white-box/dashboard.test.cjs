const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../../server/src/config/db');
const dashboard = require('../../server/src/controllers/dashboard.controller');

function reply() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
    },
  };
}

function stubQueries(t, rows) {
  return t.mock.method(db, 'query', async () => ({ rows: rows.shift() }));
}

test('Dashboard stats execute all four queries and convert count strings to numbers', async (t) => {
  const query = stubQueries(t, [[{ count: '3' }], [{ total_hours: '8.00' }], [{ count: '2' }], [{ count: '7' }]]);
  const res = reply();
  await dashboard.getDashboardStats({}, res);
  assert.equal(query.mock.callCount(), 4);
  assert.deepEqual(res.body, { activeProjects: 3, hoursLogged: 8, completedTasks: 2, pendingTasks: 7 });
});

test('Dashboard stats preserve fractional hours from the sum query', async (t) => {
  stubQueries(t, [[{ count: '1' }], [{ total_hours: '2.50' }], [{ count: '0' }], [{ count: '0' }]]);
  const res = reply();
  await dashboard.getDashboardStats({}, res);
  assert.equal(res.body.hoursLogged, 2.5, `Dashboard reported ${res.body.hoursLogged} hours for a 2.50-hour total`);
});

test('Project task counts use the same project ID in both queries', async (t) => {
  const query = stubQueries(t, [[{ count: '4' }], [{ count: '1' }]]);
  const res = reply();
  await dashboard.getProjectTaskCounts({ params: { projectId: '42' } }, res);
  assert.deepEqual(query.mock.calls.map(call => call.arguments[1]), [['42'], ['42']]);
  assert.deepEqual(res.body, { totalTasks: 4, completedTasks: 1 });
});

test('Projects with counts return the rows from the aggregation query', async (t) => {
  const projects = [{ id: 42, name: 'Example', total_tasks: '4', completed_tasks: '1' }];
  const query = stubQueries(t, [projects]);
  const res = reply();
  await dashboard.getProjectsWithTaskCounts({}, res);
  assert.equal(query.mock.callCount(), 1);
  assert.deepEqual(res.body, { projects });
});

for (const { handler, message } of [
  { handler: 'getDashboardStats', message: 'Server error while fetching dashboard statistics' },
  { handler: 'getProjectTaskCounts', message: 'Server error while fetching task counts' },
  { handler: 'getProjectsWithTaskCounts', message: 'Server error while fetching projects' },
]) {
  test(`${handler} follows its error path when a query fails`, async (t) => {
    const errorLog = t.mock.method(console, 'error', () => {});
    const query = t.mock.method(db, 'query', async () => { throw new Error('Database test failure'); });
    const res = reply();
    await dashboard[handler]({ params: { projectId: '42' } }, res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, message);
    assert.equal(query.mock.callCount(), 1);
    assert.equal(errorLog.mock.callCount(), 1);
  });
}
