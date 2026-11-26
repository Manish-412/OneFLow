const assert = require('node:assert/strict');
const { test } = require('node:test');
const { useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend({ signIn: false });

test('Rolling back a failed transaction removes the project created earlier in that transaction', async () => {
  const { pool } = fixture;
  const client = await pool.connect();
  const name = 'Project rolled back after failure';
  try {
    await client.query('BEGIN');
    const { rows: [project] } = await client.query('INSERT INTO projects (name) VALUES ($1) RETURNING id', [name]);
    await assert.rejects(client.query(
      "INSERT INTO tasks (project_id, title, priority) VALUES ($1, 'Bad priority', 'urgent')", [project.id],
    ), { code: '23514' });
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
  const { rows } = await pool.query('SELECT id FROM projects WHERE name = $1', [name]);
  assert.deepEqual(rows, []);
});

test('Recovering to a savepoint allows the corrected task to commit with its project', async () => {
  const { pool } = fixture;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [project] } = await client.query("INSERT INTO projects (name) VALUES ('Recovery project') RETURNING id");
    await client.query('SAVEPOINT task_entry');
    await assert.rejects(client.query(
      "INSERT INTO tasks (project_id, title, priority) VALUES ($1, 'Recovered task', 'urgent')", [project.id],
    ), { code: '23514' });
    await client.query('ROLLBACK TO SAVEPOINT task_entry');
    await client.query("INSERT INTO tasks (project_id, title, priority) VALUES ($1, 'Recovered task', 'high')", [project.id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  const { rows } = await pool.query("SELECT title, priority FROM tasks WHERE title = 'Recovered task'");
  assert.deepEqual(rows, [{ title: 'Recovered task', priority: 'high' }]);
});
