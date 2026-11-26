const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const categories = ['white-box', 'black-box'];
const suites = [
  { id: 'unit', title: 'Backend unit tests', file: 'white-box/unit/backend.test.cjs' },
  { id: 'integration', title: 'Local integration', file: 'black-box/integration/localhost.test.cjs' },
  { id: 'black-box', title: 'Boundary values and equivalence classes', file: 'black-box/boundary.test.cjs' },
  { id: 'state-based', title: 'Task and project state transitions', file: 'black-box/state-based/task-lifecycle.test.cjs' },
  {
    id: 'white-box', title: 'Dashboard controller coverage', file: 'white-box/dashboard.test.cjs',
    options: ['--experimental-test-coverage', '--test-coverage-include=server/src/controllers/dashboard.controller.js'],
  },
  { id: 'performance', title: 'Loopback API performance', file: 'black-box/performance/localhost.test.cjs' },
  { id: 'static', title: 'TypeScript and backend syntax', file: 'white-box/static/suite.test.cjs' },
  { id: 'build', title: 'Production build artifacts', file: 'black-box/build/suite.test.cjs' },
  { id: 'documentation', title: 'Local setup documentation', file: 'white-box/documentation/suite.test.cjs' },
  { id: 'system', title: 'Project, task, and timesheet system workflow', file: 'black-box/system/suite.test.cjs' },
  { id: 'acceptance', title: 'Account approval and role filters', file: 'black-box/acceptance/suite.test.cjs' },
  { id: 'regression', title: 'Timesheet edit and deletion regression checks', file: 'black-box/regression/suite.test.cjs' },
  { id: 'internationalization', title: 'Unicode profile and project data', file: 'black-box/internationalization/suite.test.cjs' },
  { id: 'http-contract', title: 'HTTP statuses and response bodies', file: 'black-box/http-contract/suite.test.cjs' },
  { id: 'data-integrity', title: 'Foreign keys, valid statuses, and cascading deletion', file: 'white-box/data-integrity/suite.test.cjs' },
  { id: 'finance-scenario', title: 'Sales and purchase records linked to invoices and bills', file: 'white-box/finance-scenario/suite.test.cjs' },
  { id: 'concurrency', title: 'Concurrent task creation and partial edits', file: 'black-box/concurrency/suite.test.cjs' },
  { id: 'recovery', title: 'Transaction rollback and savepoint recovery', file: 'white-box/recovery/suite.test.cjs' },
  { id: 'configuration', title: 'Database, proxy, and signing configuration', file: 'white-box/configuration/suite.test.cjs' },
  { id: 'account-validation', title: 'Password lengths and email normalization', file: 'white-box/account-validation/suite.test.cjs' },
];

function runSuites(selected) {
  let failed = 0;
  for (const { title, file, options = [] } of selected) {
    console.log(`\n--- ${title} ---`);
    const result = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...options, path.join('testing', file)], {
      cwd: root, stdio: 'inherit',
    });
    if (result.error) console.error(result.error.message);
    if (result.status !== 0) failed++;
  }
  console.log(`\nSuites completed: ${selected.length}    Passed: ${selected.length - failed}    Failed: ${failed}`);
  if (failed) process.exitCode = 1;
}

const args = process.argv.slice(2);
const [option, category] = args;
if (args.length === 1 && option === '--list') {
  for (const { id, title, file } of suites) {
    console.log(`${id.padEnd(24)} ${file.split('/')[0].padEnd(10)} ${title}`);
  }
} else if (option === '--category') {
  if (args.length === 2 && categories.includes(category)) {
    runSuites(suites.filter(({ file }) => file.startsWith(`${category}/`)));
  } else {
    console.error(`Use --category with one of: ${categories.join(', ')}.`);
    process.exitCode = 2;
  }
} else {
  const unknown = args.filter(id => !suites.some(suite => suite.id === id));
  if (unknown.length) {
    console.error(`Unknown suite: ${unknown.join(', ')}. Use --list to see suite IDs.`);
    process.exitCode = 2;
  } else {
    runSuites(args.length ? suites.filter(suite => args.includes(suite.id)) : suites);
  }
}
