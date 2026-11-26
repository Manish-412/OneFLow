const { after, before } = require('node:test');
const { createMemberSession, requestJson, startTestBackend } = require('./isolated-backend.cjs');

function useTestBackend({ signIn = true } = {}) {
  const fixture = {};
  let backend;
  before(async () => {
    backend = await startTestBackend();
    const member = signIn ? await createMemberSession(backend) : undefined;
    Object.assign(fixture, {
      ...backend,
      member,
      api: (route, options) => requestJson(`${backend.url}/api${route}`, { token: member?.token, ...options }),
    });
  });
  after(async () => backend?.close());
  return fixture;
}

async function seedProject(pool, name) {
  const { rows: [project] } = await pool.query('INSERT INTO projects (name) VALUES ($1) RETURNING id', [name]);
  return project.id;
}

async function seedTask(pool, projectId, title) {
  const { rows: [task] } = await pool.query(
    'INSERT INTO tasks (project_id, title) VALUES ($1, $2) RETURNING id', [projectId, title],
  );
  return task.id;
}

module.exports = { seedProject, seedTask, useTestBackend };
