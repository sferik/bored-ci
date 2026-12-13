# Contributing

Thanks for helping. Open an issue to discuss larger changes before sending a pull request.

## Setup and Validation

Install Node 24 or later and Docker. Tests need a Valkey server on port 6379, or on `VALKEY_PORT`.

```sh
npm install
docker run --detach --rm --name valkey --publish 6379:6379 valkey/valkey:9.2
npm test
npm run lint
npm run build
```

- `npm test` runs the tests and reports line and branch coverage in `coverage`, which the `Test` workflow uploads to [Coveralls](https://coveralls.io/github/dblock/bored-ci).
- `npm run lint` type-checks, runs ESLint and Prettier on the code, and checks the Markdown: title-case headings, one source line per paragraph, spelling and links. Add real words that the spelling check rejects to [`.spellcheck.txt`](.spellcheck.txt). `npm run format` fixes what it can.
- `npm run build` bundles the actions and the `bored-ci` command into `dist` directories, which Git ignores. Releases add them in a build commit, as [RELEASING](RELEASING.md) describes.
- `npm run logo` draws [`assets/logo.svg`](assets/logo.svg) from [`scripts/logo.ts`](scripts/logo.ts). Run it after changing the script, since a test fails when the two differ.

TypeScript stays on 6.0 until typescript-eslint supports TypeScript 7.

## Tests

Tests live in `test` and run with Vitest against a real Valkey server and real Docker containers. Add behavioral tests for new behavior and its errors, and keep coverage of `src` complete except for defensive fallbacks.

- The worker and coordinator tests cover optional workers in `test/coordinator.test.ts`, `test/worker.test.ts` and `test/queue.test.ts`, with real Valkey; a worker that registers with `optional: true` is the model of a laptop.
- `test/local-worker.test.ts` runs `bored-ci work` against a real gate, with a real ssh signature from a key that the test makes with `ssh-keygen`, a real Valkey store and a real git repository; it needs `ssh-keygen` and `git`. `test/work.test.ts` runs the command and its built bundle, and a fake GitHub stands in for the API.
- The tests in `test/main` run the action entry points in `src/main` in the test process, with [`test/helpers/actions.ts`](test/helpers/actions.ts). Each test starts a coordinator and its workers against a real store in a container. The helper stands in for each job's inputs, logs and outputs, the run's artifacts and cache, and the tunnel. Each entry point exports `finished`, which settles when it is done, for these tests.
- `npm run test:adapters` runs the runners in [`runners`](runners) and the adapters in [`worker/adapters`](worker/adapters) with the real test runners, in the fixture projects in `test/fixtures`. It needs no Valkey server, and `npm run test:adapters -- test/adapters/minitest.test.ts` runs one file.
  - Jest, Vitest and Playwright come with the development dependencies. The Playwright fixture has no browser tests, so it needs no browsers.
  - RSpec and Minitest use the gems in `demo`, so run `bundle install` there first. `BUNDLE_GEMFILE` picks other gems, such as `test/bundles/minitest-5/Gemfile` for Minitest 5.
  - The pytest, Go and Cargo tests need `pytest`, `go` and `cargo` on the `PATH`.
  - Outside CI, the tests of a test runner that is not installed skip.

## Test Runners

A test runner is a file in [`runners`](runners), named by its id, in the format of [Custom Runners](docs/runners/custom.md#format). Adding one needs no code, only:

- The file, such as [`runners/minitest.yml`](runners/minitest.yml).
- Tests of its list and run commands with `describeRunner` in `test/adapters/<id>.test.ts`.
- A matrix entry of `test: <id>` in an `adapters-*.yml` workflow.
- A page in [`docs/runners`](docs/runners) whose first YAML block is the recipe that the file renders.
- Its id in the descriptions of the `run` and `serve` inputs.

Tests check the last three. An adapter for `serve` is a script in [`worker/adapters`](worker/adapters) with tests in `test/adapters`.

## Benchmarks

`npm run bench` runs [`bench/queue.bench.ts`](bench/queue.bench.ts) against the same Valkey server as the tests. It measures filling, draining and summarizing the queue. Compare the table before and after a change to the queue or its Lua scripts, and quote both in the pull request.

The `Benchmark` workflow runs only on demand, from the Actions tab or with `gh workflow run benchmark.yml --ref <branch>`. It writes the same table to the job summary, and does not fail on slower numbers. It also measures a whole run of a coordinator and three workers on 60 tasks of a second each, and the `Workflow Report` job writes where the time went with [`bench/workflow/report.ts`](bench/workflow/report.ts). Compare several runs, since one run on shared runners says little.

## Continuous Integration

- `Test`, `Lint` and `Package` run on every pull request and on `main`. `Package` installs the packed npm package in an empty project and runs `bored-ci --version`.
- The three demos run the specs in [`demo`](demo) end to end through the public tunnels. They run only on demand, so run the ones that your change affects and say which in the pull request: pick one in the Actions tab and press Run workflow, or run `gh workflow run "Demo Key" --ref <branch>`, or all three with `for demo in Demo "Demo Key" "Demo Plain"; do gh workflow run "$demo" --ref <branch>; done`. GitHub lists a workflow for running only once its file is on the default branch. `Demo` uses OIDC tokens, `Demo Key` uses the key in the Actions cache, and `Demo Plain` turns encryption off.
- The adapters workflows run each runner and adapter with its real test runner, and the RSpec, Minitest, Jest, Vitest and Playwright adapters on Windows too.
- `Demo Playwright` runs [`demo/playwright`](demo/playwright), Chromium tests against a small app that Playwright starts, on one coordinator and three workers. It runs only on demand, from the Actions tab or with `gh workflow run demo-playwright.yml --ref <branch>`, and never cancels a run in progress.
- `Demo Local Worker` runs [`demo/local-worker`](demo/local-worker), twelve Vitest files that take 2 to 20 seconds, on one coordinator and one hosted worker, long enough for a laptop that runs `bored-ci work` to join. It runs on demand, from the Actions tab or with `gh workflow run demo-local-worker.yml --ref <branch>`, and for pull requests that change `demo/local-worker`, and never cancels a run in progress. [Local Workers](docs/local-workers.md#demo) shows it, and [`docs/media/local-worker`](docs/media/local-worker) has the script that records it.
- Each workflow cancels its superseded pull request runs. Workflow, job and step names use title case, and CI checks workflows with [actionlint](https://github.com/rhysd/actionlint).

## Pull Requests

- Work on a topic branch named `<username>/<topic>`. Split larger changes into small pull requests stacked on each other, each based on the one below it, with one coherent commit each; amend and force-push your own branch with `--force-with-lease` to keep it that way.
- Run the validation above before every push, and update README, DESIGN, the pages in `docs` and the inputs tables when behavior or inputs change.
- Add a line to [CHANGELOG](CHANGELOG.md) for each feature, improvement or fix, linking the pull request.
- Pull requests merge by rebase only; `main` rejects force pushes and deletion, and changes reach it through pull requests, except the commits of the release workflow. Delete merged branches and their worktrees.

See [RELEASING](RELEASING.md) to release.
