# OneFlow tests

The 20 suites use Node's test runner. The runner prints each result and continues through the selected suites even if a check fails.

## Run the tests

Use Node.js 22 or later and install the root and server dependencies. Run these commands from the OneFlow root.

```sh
cd ~/OneFlow
node testing/run-suites.cjs --list
node testing/run-suites.cjs
node testing/run-suites.cjs --category white-box
node testing/run-suites.cjs --category black-box
node testing/run-suites.cjs black-box regression finance-scenario
```

If Terminal cannot find `node` and you are using the temporary Node.js installation from this setup, run `export PATH="/private/tmp/node-v22.16.0-darwin-arm64/bin:$PATH"` in that tab first.

For the full run, have PostgreSQL and `npm run dev` running. The integration suite checks the live frontend and its API proxy. The database-backed tests start separate API instances on loopback and clean up their temporary PostgreSQL schemas. The database role in `server/.env` needs permission to create schemas. The `static`, `build`, `documentation`, `configuration`, `unit`, and `white-box` suites can run independently of PostgreSQL and the development server.

## White-box suites

These checks inspect implementation details such as backend code paths, project configuration, or database behavior. Account validation belongs here because one check reads the users table after a rejected signup.

| Suite | Terminal command | What it checks |
|---|---|---|
| Unit | `node testing/run-suites.cjs unit` | Backend input validation and admin middleware |
| Dashboard coverage | `node testing/run-suites.cjs white-box` | Dashboard controller success and error paths with line and branch coverage |
| Static | `node testing/run-suites.cjs static` | React TypeScript checking and backend JavaScript syntax |
| Documentation | `node testing/run-suites.cjs documentation` | Local setup commands and database schema instructions |
| Data integrity | `node testing/run-suites.cjs data-integrity` | Foreign keys, status constraints, and cascading project deletion |
| Finance scenario | `node testing/run-suites.cjs finance-scenario` | Database relationships between orders, invoices, and bills |
| Recovery | `node testing/run-suites.cjs recovery` | PostgreSQL transaction rollback and savepoint recovery |
| Configuration | `node testing/run-suites.cjs configuration` | Local database settings, frontend proxy, and signing configuration |
| Account validation | `node testing/run-suites.cjs account-validation` | Password lengths, email normalization, duplicates, and database state after rejection |

## Black-box suites

These checks assert observable behavior through HTTP responses or generated build artifacts. Some suites seed records directly in the database to set up their HTTP checks.

| Suite | Terminal command | What it checks |
|---|---|---|
| Integration | `node testing/run-suites.cjs integration` | Local frontend proxy, signup, approval, login, and work tracking |
| Boundary values | `node testing/run-suites.cjs black-box` | Timesheet boundary values, equivalence classes, and invalid dates |
| State-based | `node testing/run-suites.cjs state-based` | Task and project transitions, including blocked, resumed, and deleted tasks |
| Performance | `node testing/run-suites.cjs performance` | Response validation and latency over two 40-request local workloads |
| Build | `node testing/run-suites.cjs build` | Production frontend compilation, entry point, and bundled assets |
| System | `node testing/run-suites.cjs system` | Time logged against a task appears in the correct project and task views |
| Acceptance | `node testing/run-suites.cjs acceptance` | Admin approval queue, account approval, and project manager filtering |
| Regression | `node testing/run-suites.cjs regression` | Timesheet edits preserve omitted fields and repeated deletion returns 404 |
| Internationalization | `node testing/run-suites.cjs internationalization` | Unicode profile names, project descriptions, and tags |
| HTTP contract | `node testing/run-suites.cjs http-contract` | Health, missing-project, and signed-out response contracts |
| Concurrency | `node testing/run-suites.cjs concurrency` | Parallel task creation and edits to distinct fields |

## Earlier recorded results

| Suite | Course topic and scope | Recorded result | Output |
|---|---|---|---|
| Black-box | Boundary value analysis and equivalence partitioning for timesheet hours and dates | 8 passed, 1 failed | [Terminal output](black-box/results.txt) · [PNG](black-box/results.png) |
| State-based | Task creation, blocking, resuming, completion, deletion, and project status transitions | 5 passed, 1 failed | [Terminal output](black-box/state-based/results.txt) · [PNG](black-box/state-based/results.png) |
| White-box | Success and error paths in all three dashboard controller handlers | 6 passed, 1 failed | [Terminal output](white-box/results.txt) · [PNG](white-box/results.png) |
| Performance | Response validation and latency for two endpoints, each measured over 40 local requests in batches of five | 2 passed | [Terminal output](black-box/performance/results.txt) · [PNG](black-box/performance/results.png) |

| Failed check | Expected | Observed |
|---|---|---|
| Submit a timesheet for February 30 | HTTP 400 | HTTP 500 |
| Update a deleted task | HTTP 404 | HTTP 500 |
| Display a 2.50-hour dashboard total | 2.5 hours | 2 hours |
