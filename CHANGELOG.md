# Changelog

## 0.6.1 (Next)

- [#111](https://github.com/dblock/bored-ci/pull/111): Encrypted the queue's traffic. The coordinator makes a certificate for each run and publishes it with the address. The gate speaks TLS 1.3 with it, and workers trust that certificate alone, so whoever runs the tunnel can no longer read or change the traffic - [@dblock](https://github.com/dblock).
- [#114](https://github.com/dblock/bored-ci/pull/114): Added the `encrypt` input, which is `true` by default and turns the TLS of the queue's traffic off when it is `false` - [@dblock](https://github.com/dblock).
- [#121](https://github.com/dblock/bored-ci/pull/121): Made `auth: key` use a client certificate through mutual TLS, so that a client without it is refused before it can send a line. It takes `encrypt` to be `true` - [@dblock](https://github.com/dblock).
- [#125](https://github.com/dblock/bored-ci/pull/125): Tested the coordinator, worker and root action entry points and the command entry point in the test process, which raised statement coverage from 86% to 98% - [@dblock](https://github.com/dblock).
- [#132](https://github.com/dblock/bored-ci/pull/132): Added the Playwright runner, which detects a Playwright project, lists its test files and tests, and runs batches of them, with `list: playwright:files` and `run: playwright` - [@dblock](https://github.com/dblock).
- [#126](https://github.com/dblock/bored-ci/pull/126): Moved the channel and the tunnels to actions-tunnel, which bored-ci installs from npm - [@dblock](https://github.com/dblock).
- [#127](https://github.com/dblock/bored-ci/pull/127): Added the `lease` and `heartbeat` inputs of the worker, the `allow` input of the coordinator, optional workers, which the run does not depend on, and the commit, repository and ref of the run in the endpoint artifact, so that a machine outside the run can help it - [@dblock](https://github.com/dblock).
- [#128](https://github.com/dblock/bored-ci/pull/128): Added `bored-ci work`, which makes a laptop an optional worker of a run in progress, with the pull requests of its user by default, a throwaway checkout of the run's commit, a confirmation and a minimal environment, and never a fork - [@dblock](https://github.com/dblock).
- [#130](https://github.com/dblock/bored-ci/pull/130): Added --workers to bored-ci work, which contributes several optional workers from one machine - [@dblock](https://github.com/dblock).
- [#131](https://github.com/dblock/bored-ci/pull/131): Made the demos run only on demand, so that they no longer hold the queue of every pull request - [@dblock](https://github.com/dblock).
- [#133](https://github.com/dblock/bored-ci/pull/133): Added a Playwright demo, Chromium tests with uneven run times against a small app, which the `Demo Playwright` workflow runs on demand - [@dblock](https://github.com/dblock).
- [#137](https://github.com/dblock/bored-ci/pull/137): Added --root, --keep, --checkout, --dir, --before, --setup, --teardown, --port and --timeout to bored-ci work, which keep a laptop worker's directories under a root and prepare each worker with commands such as npm ci - [@dblock](https://github.com/dblock).
- [#138](https://github.com/dblock/bored-ci/pull/138): Added a local worker demo, Vitest files with uneven run times that the `Demo Local Worker` workflow runs for pull requests that change it, and on demand, and that a laptop can join with `bored-ci work`, with a recording of it - [@dblock](https://github.com/dblock).
- Your contribution here.

## 0.6.0 (2026/12/13)

- [#91](https://github.com/dblock/bored-ci/pull/91): Fixed runs that failed with tasks that never ran after a worker lost its connection while taking a batch - [@dblock](https://github.com/dblock).
- [#92](https://github.com/dblock/bored-ci/pull/92): Document setting up the process of `serve: rspec` and `serve: minitest` with `RUBYOPT`, and test that it runs before the suite loads - [@dblock](https://github.com/dblock).
- [#93](https://github.com/dblock/bored-ci/pull/93): Made `auth: oidc` fail when the coordinator cannot get an OIDC token, except in pull requests from forks, where it still warns and leaves the queue open, added `auth: oidc:required`, which fails there too, and `auth: oidc:optional`, which never fails, and documented how to run ordinary jobs for pull requests from forks; set `auth: oidc:optional` to keep warning without a token everywhere - [@dblock](https://github.com/dblock).
- [#94](https://github.com/dblock/bored-ci/pull/94): Let `serve` runners reply with the seconds that each task took, which the adapters that come with the worker do, so timings tell apart tasks that run in the same batch - [@dblock](https://github.com/dblock).
- [#95](https://github.com/dblock/bored-ci/pull/95): Let `batch` set the most seconds of an auto or time batch, such as `auto:120s`, which bounds the share of the queue that one batch takes with few workers - [@dblock](https://github.com/dblock).
- [#97](https://github.com/dblock/bored-ci/pull/97): Show commands that run each batch with failed tasks again, alone and after what its process ran before it, with the seed of `serve: rspec` and `serve: minitest`, in the worker log, the job summary and `bored-ci status` - [@dblock](https://github.com/dblock).
- [#98](https://github.com/dblock/bored-ci/pull/98): Added `list: files:60s`, which queues test files, except those that took 60 seconds or more in an earlier run, which it queues as their single tests with RSpec and Minitest; estimates carry over when a file starts or stops being split - [@dblock](https://github.com/dblock).
- [#100](https://github.com/dblock/bored-ci/pull/100): Let `list: files:60s` split slow pytest files into their tests - [@dblock](https://github.com/dblock).
- [#101](https://github.com/dblock/bored-ci/pull/101): Let `list: files:60s` split slow Go packages into their tests - [@dblock](https://github.com/dblock).
- [#102](https://github.com/dblock/bored-ci/pull/102): Let `list: files:60s` split slow Vitest files into their tests, which `serve: vitest` runs by line - [@dblock](https://github.com/dblock).
- [#105](https://github.com/dblock/bored-ci/pull/105): Closed the queue in pull requests from forks. Their jobs get no OIDC tokens, so workers there prove that they belong to the run with a key that the coordinator saves in the Actions cache - [@dblock](https://github.com/dblock).
- [#106](https://github.com/dblock/bored-ci/pull/106): Renamed the values of `auth` to `auto`, `oidc`, `key` and `none`. `auto` is the new default: it uses OIDC tokens, and the key in pull requests from forks. `oidc:required` is now `oidc`, and `oidc:optional` is now `key` - [@dblock](https://github.com/dblock).
- [#108](https://github.com/dblock/bored-ci/pull/108): Rewrote [Security](docs/security.md) in plain sentences. It opens with what bored-ci protects and what it does not - [@dblock](https://github.com/dblock).

## 0.5.0 (2026/12/06)

- [#87](https://github.com/dblock/bored-ci/pull/87): Let a worker take a batch for each of several processes, which auto and time batches count and the summary shows - [@dblock](https://github.com/dblock).
- [#88](https://github.com/dblock/bored-ci/pull/88): Added the `processes` input, which runs the worker's command in several processes at once - [@dblock](https://github.com/dblock).
- [#90](https://github.com/dblock/bored-ci/pull/90): Moved workers and processes, and several queues, into documentation pages of their own - [@dblock](https://github.com/dblock).

## 0.4.1 (2026/12/05)

- [#86](https://github.com/dblock/bored-ci/pull/86): Fix `serve: minitest` loading every Minitest plugin it finds with Minitest 6, which loads only those that the project asks for: its `sprint` plugin added `test`, `lib` and `.` to the load path, and tests that passed with `rake test` failed - [@dblock](https://github.com/dblock).

## 0.4.0 (2026/12/05)

- [#67](https://github.com/dblock/bored-ci/pull/67): Test the serve runner, runner file, store and command-line branches that no test reached - [@dblock](https://github.com/dblock).
- [#73](https://github.com/dblock/bored-ci/pull/73): Run fewer jobs in CI: the action at the root of the repository runs as a worker of the `Demo` workflow, in place of a `Root Action Demo` workflow, and the `Benchmark` workflow runs only on demand, rather than on every push and pull request - [@dblock](https://github.com/dblock).
- [#69](https://github.com/dblock/bored-ci/pull/69): Fix the `serve` input on Windows runners, where the runner now replies on a local port named in `BORED_CI_REPLIES` instead of file descriptor 3, and the Vitest adapter matches test files by their Windows paths - [@dblock](https://github.com/dblock).
- [#71](https://github.com/dblock/bored-ci/pull/71): Fix `serve: rspec` running `before(:suite)` and `after(:suite)` hooks for every batch, and `serve: minitest` never running `Minitest.after_run` hooks: they now run once for the worker, and a `serve` command that exits with an error after the last batch fails the worker - [@dblock](https://github.com/dblock).
- [#68](https://github.com/dblock/bored-ci/pull/68): Let one coordinator serve several groups of workers that each run every task, such as one for each operating system, with the worker's `queue` input and the coordinator's `queues` input, and let workers find a coordinator by its `id` with their `coordinator` input - [@dblock](https://github.com/dblock).
- [#77](https://github.com/dblock/bored-ci/pull/77): Let the queues of a coordinator differ: workers that name their `queue` set its `workers`, `batch`, `retries`, `bail` and `standby` in place of the coordinator's, and a worker whose settings differ from those of its queue's first worker fails at once - [@dblock](https://github.com/dblock).
- [#81](https://github.com/dblock/bored-ci/pull/81): Simplify the Valkey store: one helper connects queues and the registry, the scripts share one server clock, and stores are looked up in one place - [@dblock](https://github.com/dblock).
- [#82](https://github.com/dblock/bored-ci/pull/82): Read artifacts with one helper, which the workers and `bored-ci status` share and which removes the temporary directory it downloads into - [@dblock](https://github.com/dblock).
- [#83](https://github.com/dblock/bored-ci/pull/83): Share what the Markdown and plain text summaries say, how runners are looked up, the pattern of names, and the waits between polls - [@dblock](https://github.com/dblock).
- [#84](https://github.com/dblock/bored-ci/pull/84): Split the coordinator action into steps that read its inputs, summarize its queues and publish their results, and name what a worker runs - [@dblock](https://github.com/dblock).

## 0.3.0 (2026/12/05)

- [#41](https://github.com/dblock/bored-ci/pull/41): Stop an auto batch once its tasks reach a share of the estimated time left, so that the slowest tasks no longer share the first batch - [@dblock](https://github.com/dblock).
- [#42](https://github.com/dblock/bored-ci/pull/42): Document that the `workers` input sizes the first batches and that workers wait for every task to finish - [@dblock](https://github.com/dblock).
- [#43](https://github.com/dblock/bored-ci/pull/43): Run single tests with `serve: minitest`, from tasks that name a test file and a test, such as `test/user_test.rb:test_name` - [@dblock](https://github.com/dblock).
- [#44](https://github.com/dblock/bored-ci/pull/44): Workers check for the coordinator's queue every second in their first minute, rather than every 5 seconds - [@dblock](https://github.com/dblock).
- [#46](https://github.com/dblock/bored-ci/pull/46): Add an action at the root of the repository, `dblock/bored-ci`, which is the coordinator with `list` and a worker with `run` or `serve`, so that GitHub Marketplace can list bored-ci - [@dblock](https://github.com/dblock).
- [#47](https://github.com/dblock/bored-ci/pull/47): Count the jobs of the workers' matrix in `auto` and `time` batches when the coordinator has no `workers` input, so that the first worker to start no longer takes a batch sized for a queue of its own - [@dblock](https://github.com/dblock).
- [#48](https://github.com/dblock/bored-ci/pull/48): Let workers exit when the queue is empty, except for one that stands by for tasks that come back, or as many as the coordinator's new `standby` input says, and those with a task that is being retried, so that worker jobs no longer all last as long as the slowest - [@dblock](https://github.com/dblock).
- [#49](https://github.com/dblock/bored-ci/pull/49): Name the usual commands of a test runner: `list: files` and `list: tests` list the test files and single tests of the project's runner, and `run: rspec`, or another runner, runs a batch, where `run: rspec` and `run: jest` used to run those commands as written; `bored-ci init` writes these names and knows Minitest and Vitest - [@dblock](https://github.com/dblock).
- [#50](https://github.com/dblock/bored-ci/pull/50): Describe each test runner in a file in `runners`, so that adding one needs no code, and let a runner name any list strategy besides `files` and `tests` - [@dblock](https://github.com/dblock).
- [#51](https://github.com/dblock/bored-ci/pull/51): Add custom runners: the `runner` input names a file that adds a test runner, or replaces one that comes with bored-ci, looked for in the working directory, the root of the repository and `.github/bored-ci/runners` - [@dblock](https://github.com/dblock).
- [#52](https://github.com/dblock/bored-ci/pull/52): List single tests in the recipe of a runner that can, as `bored-ci init` then does for Minitest with `list: tests` and `serve: minitest`, and list a Minitest file whole when it declares tests in a way that `list: tests` cannot read - [@dblock](https://github.com/dblock).
- [#54](https://github.com/dblock/bored-ci/pull/54): List the single examples of RSpec with `list: tests`, which the RSpec adapter fails one by one, and name the strategy of a runner's recipe with `default` in its file - [@dblock](https://github.com/dblock).
- [#55](https://github.com/dblock/bored-ci/pull/55): List the single tests of pytest with `list: tests` - [@dblock](https://github.com/dblock).
- [#53](https://github.com/dblock/bored-ci/pull/53): Add a Cargo runner for Rust, `list: files` and `run: cargo`, whose tasks are single tests - [@dblock](https://github.com/dblock).
- [#56](https://github.com/dblock/bored-ci/pull/56): Test the list and run commands of every runner with its real test runner in CI, with new `Go Adapters` and `Rust Adapters` workflows, and require those tests of every runner - [@dblock](https://github.com/dblock).
- [#57](https://github.com/dblock/bored-ci/pull/57): Reduce the README to getting started with the results of the [demo](https://github.com/dblock/ci-queue-actions-demo), move the inputs into `docs/configuration.md`, and shorten the test runner pages - [@dblock](https://github.com/dblock).
- [#58](https://github.com/dblock/bored-ci/pull/58): Benchmark a whole workflow run in CI and report where its time goes; the results artifact now holds the phases of the coordinator and each worker's time on batches - [@dblock](https://github.com/dblock).
- [#59](https://github.com/dblock/bored-ci/pull/59): Start the coordinator's store, tunnel and list of tasks at the same time, so that workers connect sooner - [@dblock](https://github.com/dblock).
- [#61](https://github.com/dblock/bored-ci/pull/61): Publish the coordinator's results and that it is done at the same time, so that it finishes sooner - [@dblock](https://github.com/dblock).
- [#62](https://github.com/dblock/bored-ci/pull/62): Default the coordinator's `standby` input to `0`, so that no worker waits for the slowest one; set it to `1` to keep a worker for the tasks of a lost one - [@dblock](https://github.com/dblock).
- [#63](https://github.com/dblock/bored-ci/pull/63): Run the Alpine image of Valkey, half the download, so that the coordinator's store starts sooner - [@dblock](https://github.com/dblock).
- [#64](https://github.com/dblock/bored-ci/pull/64): Let the coordinator's `store` input name a whole image, such as `valkey=public.ecr.aws/valkey/valkey:9.2-alpine`, to pull it from another registry - [@dblock](https://github.com/dblock).
- [#65](https://github.com/dblock/bored-ci/pull/65): Stop a worker's `serve` runner that is still starting when the worker finishes, such as one that starts after the coordinator is done, instead of hanging until the job times out - [@dblock](https://github.com/dblock).

## 0.2.0 (2026/12/05)

- [#17](https://github.com/dblock/bored-ci/pull/17): Publish a `bored-ci` npm package with a command that prints its version and usage and no dependencies, released with the actions - [@dblock](https://github.com/dblock).
- [#18](https://github.com/dblock/bored-ci/pull/18): Add `bored-ci init`, which detects a project's test runner and writes a workflow that runs its tests across worker jobs - [@dblock](https://github.com/dblock).
- [#19](https://github.com/dblock/bored-ci/pull/19): Add `bored-ci list`, which lists the tasks and estimates the batches that workers would take - [@dblock](https://github.com/dblock).
- [#20](https://github.com/dblock/bored-ci/pull/20): Add `bored-ci run`, which runs the tests on local workers from a queue in a local store - [@dblock](https://github.com/dblock).
- [#21](https://github.com/dblock/bored-ci/pull/21): Add `bored-ci status`, which prints the results of a workflow run from a results artifact that the coordinator now uploads - [@dblock](https://github.com/dblock).
- [#23](https://github.com/dblock/bored-ci/pull/23): Run the slowest tasks first and size auto batches by time, from timings of earlier runs kept in the Actions cache - [@dblock](https://github.com/dblock).
- [#24](https://github.com/dblock/bored-ci/pull/24): Size auto batches by count again and add `batch: time` to size them by estimated time, while both still run the slowest tasks first - [@dblock](https://github.com/dblock).
- [#25](https://github.com/dblock/bored-ci/pull/25): Add a worker `serve` input, which starts a runner once and feeds it every batch, and record each task of a batch as passed or failed - [@dblock](https://github.com/dblock).
- [#26](https://github.com/dblock/bored-ci/pull/26): Add an RSpec adapter for the worker `serve` input, `serve: rspec`, which runs every batch in one process - [@dblock](https://github.com/dblock).
- [#28](https://github.com/dblock/bored-ci/pull/28): Add a Minitest adapter for the worker `serve` input, `serve: minitest`, which loads each test file once - [@dblock](https://github.com/dblock).
- [#32](https://github.com/dblock/bored-ci/pull/32): Size the first auto and time batches by the expected number of workers, so that the first worker to start no longer takes the largest batch of the slowest tasks - [@dblock](https://github.com/dblock).
- [#33](https://github.com/dblock/bored-ci/pull/33): Add a Demo to the README, comparing bored-ci with parallel_tests-ci on the specs of Posebook - [@dblock](https://github.com/dblock).
- [#29](https://github.com/dblock/bored-ci/pull/29): Add a Jest adapter for the worker `serve` input, `serve: jest`, which starts Jest once - [@dblock](https://github.com/dblock).
- [#30](https://github.com/dblock/bored-ci/pull/30): Add a Vitest adapter for the worker `serve` input, `serve: vitest`, which starts Vitest and its Vite server once - [@dblock](https://github.com/dblock).
- [#31](https://github.com/dblock/bored-ci/pull/31): Run the adapter tests, the demo and the benchmark in workflows of their own, and test the Minitest adapter against Minitest 5 - [@dblock](https://github.com/dblock).
- [#36](https://github.com/dblock/bored-ci/pull/36): When re-running only failed jobs, workers replay the failed tasks after waiting `replay` seconds for a coordinator - [@dblock](https://github.com/dblock).
- [#37](https://github.com/dblock/bored-ci/pull/37): Add a coordinator `bail` input and a `bored-ci run --bail` option, which stop taking tasks after that many fail - [@dblock](https://github.com/dblock).

## 0.1.0 (2026/12/04)

- [#1](https://github.com/dblock/bored-ci/pull/1): Distribute tests across GitHub Actions jobs from a Valkey queue exposed through a Pinggy or bore tunnel - [@dblock](https://github.com/dblock).
- [#2](https://github.com/dblock/bored-ci/pull/2): Choose a tunnel and its server with one `tunnel` input, such as `bore://bore.example.com` - [@dblock](https://github.com/dblock).
- [#4](https://github.com/dblock/bored-ci/pull/4): Choose the store that holds the queue with a `store` input, behind a `Queue` interface that other stores can implement - [@dblock](https://github.com/dblock).
- [#5](https://github.com/dblock/bored-ci/pull/5): Add a security policy, a Sponsor button, coverage on Coveralls, and cancel superseded pull request runs - [@dblock](https://github.com/dblock).
- [#6](https://github.com/dblock/bored-ci/pull/6): Add a logo - [@dblock](https://github.com/dblock).
- [#7](https://github.com/dblock/bored-ci/pull/7): Lint the documentation with ESLint, checking heading case, links and unlinked pages, and restructure the contributor documents - [@dblock](https://github.com/dblock).
- [#8](https://github.com/dblock/bored-ci/pull/8): Test endpoint publishing and discovery, the Pinggy tunnel, and a real bore tunnel end to end - [@dblock](https://github.com/dblock).
- [#9](https://github.com/dblock/bored-ci/pull/9): Benchmark the queue with `npm run bench` and in CI - [@dblock](https://github.com/dblock).
- [#10](https://github.com/dblock/bored-ci/pull/10): Document other test runners and what happens when the coordinator or workers fail to start - [@dblock](https://github.com/dblock).
- [#11](https://github.com/dblock/bored-ci/pull/11): Make the coordinator's `workers` input optional, and let workers that start after the coordinator finished exit successfully - [@dblock](https://github.com/dblock).
- [#12](https://github.com/dblock/bored-ci/pull/12): Rename the coordinator's `timeout-minutes` input to `timeout` and the worker's `wait-minutes` to `wait`, in seconds - [@dblock](https://github.com/dblock).
- [#13](https://github.com/dblock/bored-ci/pull/13): Move failure handling, stores, tunnels and test runner examples into pages in `docs`, and describe in README how the coordinator advertises its queue - [@dblock](https://github.com/dblock).
- [#14](https://github.com/dblock/bored-ci/pull/14): Rename `batch-size` to `batch` and default it to `auto`, which shrinks batches as the queue empties, from at most 10 tasks or `auto:<n>` down to one, so workers finish close together; a number still takes batches of that size - [@dblock](https://github.com/dblock).
- [#15](https://github.com/dblock/bored-ci/pull/15): Let only jobs of the same run through to the queue, which prove it with GitHub OIDC tokens issued for a one-time challenge, when the jobs have the `id-token: write` permission, unless `auth: none` turns it off - [@dblock](https://github.com/dblock).
- [#16](https://github.com/dblock/bored-ci/pull/16): Release with npm-package-release, which tags a build commit with both actions' bundles, so `main` no longer commits `dist` - [@dblock](https://github.com/dblock).
