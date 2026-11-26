const assert = require('node:assert/strict');
const { test } = require('node:test');
const { seedProject, seedTask, useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend({ signIn: false });

test('Projects cannot point to a nonexistent manager', async () => {
  await assert.rejects(fixture.pool.query(
    "INSERT INTO projects (name, project_manager_id) VALUES ('Missing manager', -1)",
  ), { code: '23503', constraint: 'projects_project_manager_id_fkey' });
});

test('PostgreSQL rejects unsupported task and project statuses', async () => {
  const { pool } = fixture;
  const projectId = await seedProject(pool, 'Constraint project');
  const taskId = await seedTask(pool, projectId, 'Constraint task');
  await assert.rejects(pool.query("UPDATE tasks SET status = 'closed' WHERE id = $1", [taskId]), { code: '23514' });
  await assert.rejects(pool.query("UPDATE projects SET status = 'closed' WHERE id = $1", [projectId]), { code: '23514' });
});

test('Deleting a project cascades to its expenses and leaves other projects intact', async () => {
  const { pool } = fixture;
  const removed = await seedProject(pool, 'Project to remove');
  const retained = await seedProject(pool, 'Project to keep');
  await pool.query('INSERT INTO expenses (project_id, amount) VALUES ($1, 10), ($2, 20)', [removed, retained]);
  await pool.query('DELETE FROM projects WHERE id = $1', [removed]);
  const { rows } = await pool.query('SELECT project_id, amount FROM expenses');
  assert.deepEqual(rows, [{ project_id: retained, amount: '20.00' }]);
});
