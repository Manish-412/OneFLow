const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { readdir } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../../..');

test('The React frontend passes the project TypeScript checker', () => {
  const checker = require.resolve('typescript/bin/tsc', { paths: [root] });
  const result = spawnSync(process.execPath, [checker, '--noEmit', '--pretty', 'false'], { cwd: root, encoding: 'utf8' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('Every backend JavaScript file parses with Node.js', async t => {
  const source = path.join(root, 'server/src');
  const entries = await readdir(source, { recursive: true, withFileTypes: true });
  const scripts = entries.filter(entry => entry.isFile() && entry.name.endsWith('.js'));
  assert.ok(scripts.length > 0, 'The syntax checker must find backend files');
  for (const script of scripts) {
    const file = path.join(script.parentPath, script.name);
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, `${path.relative(root, file)}\n${result.stderr}`);
  }
  t.diagnostic(`${scripts.length} backend JavaScript files checked`);
});
