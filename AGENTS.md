# Working on bored-ci

Read [CONTRIBUTING](CONTRIBUTING.md) for commands and pull request rules and [DESIGN](DESIGN.md) for the queue protocol before changing behavior.

## Purpose

bored-ci distributes tests across GitHub Actions jobs from a queue that a coordinator job runs in a container and exposes through a TCP tunnel. It needs no service outside GitHub Actions and the tunnel. It does not run tests itself and keeps no state between runs except task timings in the Actions cache.

## Layout

- `coordinator/action.yml` and `worker/action.yml` are the two JavaScript actions; each runs a bundle in its `dist`, built from `src/main`. `action.yml` at the root is the action that GitHub Marketplace lists, with the inputs of both: its bundle in the root `dist`, built from `src/main/index.ts`, runs the coordinator when `list` is set and a worker when `run` or `serve` is. The bundles are not committed: each release tags a build commit that adds them, as [RELEASING](RELEASING.md) describes.
- `src/cli.ts` is the `bored-ci` command, with a module per subcommand in `src/cli`; `runners` holds a file for each test runner, with how to detect it, its list, run and serve commands and the steps that set it up; `src/runner-files.ts` reads them for the build and the tests, which compile them into `src/runners.ts`, which renders the workflow recipes, and reads the custom runner that the `runner` input names. `src/plan.ts` estimates batches with the formulas of the Valkey store's `TAKE` script, by count and by time; change both together, as tests compare them. `src/timings.ts` learns task timings from a run's batches, and `src/history.ts` caches them between runs.
- `src/queue.ts` is the `Queue` interface; `src/stores` holds the stores that implement it and the container that runs them. The channel and the tunnels come from the `actions-tunnel` dependency.
- `docs` holds the user documentation: the inputs in `docs/configuration.md`, guides to workers and processes and to several queues, failure handling, a page for each store in `docs/stores` and tunnel in `docs/tunnels`, and examples for test runners in `docs/runners`; add a page with each new store or tunnel.
- `test` holds the Vitest tests, `test/main` the tests that run the action entry points with `test/helpers/actions.ts`, `bench` the queue benchmark, `test/adapters` the tests of the adapters in `worker/adapters`, `demo` the RSpec specs that the `Demo` workflow runs end to end and `demo/playwright`, a project of Chromium tests against a small app that the `Demo Playwright` workflow runs on demand, `demo/local-worker`, a project of Vitest files with uneven run times that the `Demo Local Worker` workflow runs on demand, for a laptop to join with `bored-ci work`, `docs/media/local-worker` the vhs script that records that, and `scripts/logo.ts` draws `assets/logo.svg`.

## Invariants

- Keep queue state changes atomic in Lua scripts in `src/stores/valkey.ts`, and update the key table in [Valkey](docs/stores/valkey.md#keys) when keys change.
- Add a store as a module in `src/stores` that implements `Queue` from `src/queue.ts`, and register it in `src/stores/index.ts`. Tunnels belong to actions-tunnel.
- Add a test runner as `runners/<id>.yml` and a page in `docs/runners`, with no code unless it has an adapter in `worker/adapters`; keep the recipe that its file renders identical to the YAML in its page, and link the page to the file, which a test checks, and name it in the descriptions of the `run` and `serve` inputs. Change the format of these files together with [Custom Runners](docs/runners/custom.md), since projects write them too.
- An optional worker, such as the local worker, counts toward neither the workers that the coordinator waits for nor `workers`, and never stands by; keep it out of every count of workers in `progress`, the Lua scripts and the coordinator, and keep its failures reported by the coordinator, since no job reports them.
- `bored-ci work` runs the code of a commit on a person's machine: keep forks and other repositories refused, the run's confirmation, the minimal environment and the filter of runs that defaults to the user's own pull requests; with `--workers` each worker needs its own checkout directory, home, registration and failure; it deletes only directories that carry the `.bored-ci-work` marker and refuses a root that is `/`, the home directory or the current directory; `--before`, `--setup` and `--teardown` use the minimal environment of the batches, and the teardown always runs, and never counts toward the coordinator's `workers`; keep [Local Workers](docs/local-workers.md) true when they change. It uses the library through `joinOutside`, `sshAnswer` and `parseChannelEndpoint`, and the GitHub REST calls live in `src/github.ts`.
- Test failures fail only worker jobs; the coordinator fails only for coordination problems, such as a timeout or tasks that never ran.
- Never print or publish anything that would let others reach the queue beyond its address, and keep tunnel processes from reading the runner's own SSH keys or agent.
- The channel and the tunnels are the `actions-tunnel` library. Keep queue code out of it, and use it only through `hostChannel`, `joinChannel` and the endpoint functions, with the service named `store` and the scope `bored-ci` in `src/endpoint.ts`. Only add fields to the endpoint artifact.
- Pin `actions-tunnel` to an exact released version, and update it with `npm install --save-exact --save-dev actions-tunnel@<version>`. Describe changes of its handshake in [Security](docs/security.md) and [Channel](docs/channel.md).
- Never fall back to an open queue without a warning: the library's gate guards every connection through the tunnel unless `auth` is `none`, and its private keys never cross the tunnel and are never logged or published. Keep the opening statement of [Security](docs/security.md) true.
- Messages are full sentences ending with a period.
- Keep the inputs tables in `docs/configuration.md` in step with `coordinator/action.yml` and `worker/action.yml`, and the inputs of the root `action.yml` in step with both, which a test checks.
- The actions run on the runner's Node 24; do not add a step to the actions that installs Node.

## Validation

Run these before every commit:

```sh
npm run lint
npm test
npm run build
```

`npm test` needs a Valkey server (see CONTRIBUTING) and reports coverage. After changing an adapter, also run `npm run test:adapters`, which needs `bundle install` in `demo` for the Ruby adapters; every runner needs `describeRunner` tests in `test/adapters/<id>.test.ts`, which run its list and run commands with the real test runner, and a matrix entry with `test: <id>` in an `adapters-*.yml` workflow (`Ruby Adapters`, `Node Adapters`, `Python Adapters`, `Go Adapters`, `Rust Adapters`), which a test checks. Add behavioral tests for new behavior and errors, aim for full coverage of `src`, including the action entry points in `src/main`, which the tests in `test/main` run in the test process, and explain any remaining gap in the pull request.

## Pull Requests

Follow [CONTRIBUTING](CONTRIBUTING.md#pull-requests): topic branches, small stacked pull requests, one commit each, rebase merges only, and a changelog entry. Disclose AI authorship in pull request descriptions and comments. Never push to `main`, force-push it, publish releases, or move tags unless the maintainer explicitly asks; see [RELEASING](RELEASING.md).
