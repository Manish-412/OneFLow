const assert = require('node:assert/strict');
const { access, readFile } = require('node:fs/promises');
const path = require('node:path');
const { before, test } = require('node:test');

const root = path.resolve(__dirname, '../../..');
let guide;

before(async () => {
  const contents = await readFile(path.join(root, 'README.md'));
  const encoding = contents[0] === 0xff && contents[1] === 0xfe ? 'utf16le' : 'utf8';
  guide = contents.toString(encoding).split('### Run locally')[1]?.split('## ')[0];
  assert.ok(guide, 'The README should contain local setup instructions');
});

test('The documented npm dev command exists and starts both project components', async () => {
  assert.match(guide, /npm run dev/);
  const { scripts } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  assert.match(scripts.dev, /npm run server/);
  assert.match(scripts.dev, /npm start/);
});

test('The documented database schema path exists and loads in one transaction', async () => {
  const command = guide.split('\n').find(line => line.includes('psql ') && line.includes(' -f '));
  assert.ok(command, 'The README should show the PostgreSQL schema load command');
  assert.ok(command.includes('--single-transaction'));
  assert.ok(command.includes('ON_ERROR_STOP=1'));
  const schemaPath = command.trim().split(' -f ')[1];
  await access(path.join(root, schemaPath));
});
