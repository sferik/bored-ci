# Local Workers

`bored-ci work` makes your own machine one more worker of a run that is in progress. It takes batches from the run's queue, runs them on your machine at the commit that the run tests, and reports the results like any worker. The run does not depend on it: it is an [optional worker](workers.md#optional-workers), so it never delays the run, and a laptop that closes its lid costs the run nothing.

## Why It Does Not Stall a Run

- The coordinator does not count it among the workers that it waits for, or in `workers`, so the run ends when the workers that it depends on are done, whether or not the local worker is.
- It never stands by. When the queue is empty, it stops.
- Its batch goes back to the queue when its lease ends, as for any lost worker, and the other workers run it. Keep `standby` set, so that a worker is still there when a batch comes back; see [Optional Workers](workers.md#optional-workers). The local worker's `--lease` is how long that takes, 30 seconds by default.
- The run does not stop early when the local worker is the only worker so far.

## Setting up the Run

Give the coordinator the logins that may help, with `allow`, and keep `standby` for the batches of a local worker that disappears. `allow` needs TLS and a gate, so `auth` cannot be `none`:

```yaml
jobs:
  coordinator:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v7
      - uses: dblock/bored-ci/coordinator@v0
        with:
          list: files
          workers: 3
          standby: 1
          allow: dblock
```

The workers need nothing more. Only the logins in `allow` may use the queue from outside the run; see [Security](security.md#people-outside-the-run).

## Running It

You need Node 24 or later, git, OpenSSH with an `ssh-ed25519` key listed on your GitHub account at `https://github.com/<login>.keys`, and a token that can read the repository's Actions artifacts, from `GITHUB_TOKEN` or `GH_TOKEN`, else from `gh auth login`. The token goes to GitHub's API alone, never to the tunnel.

```console
$ npx bored-ci work owner/repo
Looking for runs of pull_request events by dblock, not on the default branch.
No run of owner/repo is in progress.
Helping run 42 of owner/repo, attempt 1, as dblock.
About to run the tasks of run 42 on this machine:
  repository: owner/repo
  commit: 0123456789abcdef0123456789abcdef01234567
  command: bundle exec rspec
  root: /home/you/.cache/bored-ci/work
  directory: /home/you/.cache/bored-ci/work/owner-repo/42/worker-1/checkout
  run: https://github.com/owner/repo/actions/runs/42
This runs the code of that commit, and the commands above, with your account's permissions; it is not sandboxed.
Run the tasks of run 42 here? [y/N] y
```

It polls every 15 seconds while it waits, and prints a line only when what it has to say changes. After a run's queue is empty, it goes back to waiting for the next run. With `--once` it exits after one run. Ctrl-C stops it: it stops taking batches, stops the one that it is running, and does not report that one, so the batch goes back to the queue when its lease ends.

| Option                     | Default                             | Description                                                                                                                        |
| -------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `--run <id>`               | the latest that qualifies           | The run to help. A run that you name is not filtered by the options below, except that a fork is always refused.                   |
| `--branch <name>`          |                                     | Only look at the runs of this branch.                                                                                              |
| `--name <name>`            | `bored-ci`                          | The coordinator's `id` input, or else its `name`.                                                                                  |
| `--login <login>`          | the login of the token              | The GitHub login to prove, which the run's `allow` must list.                                                                      |
| `--key <file>`             | a key from `ssh-agent`              | The `ssh-ed25519` key file to sign with, public or private.                                                                        |
| `--command <command>`      | the workflow's `run` at that commit | The command that runs a batch. It wins over the workflow's.                                                                        |
| `--env <NAME=value>`       |                                     | A variable for the command; repeat it. See [Security](#security).                                                                  |
| `--workers <n\|auto>`      | `1`                                 | How many workers to run on this machine, up to 64. See [Several Workers](#several-workers).                                        |
| `--root <dir>`             | `~/.cache/bored-ci/work`            | Where the command keeps its directories. See [Setup](#setup).                                                                      |
| `--keep`                   |                                     | Keep the directories of a run after it, instead of removing them.                                                                  |
| `--checkout <command>`     | the built-in fetch                  | How the commit gets into `{dir}`, or `none` to use the existing `--dir`.                                                           |
| `--dir <path>`             |                                     | With `--checkout none`, the existing directory to run in; it may contain `{index}`.                                                |
| `--before <command>`       |                                     | Run once before any worker checks out.                                                                                             |
| `--setup <command>`        |                                     | Run for each worker in its directory, before its first batch.                                                                      |
| `--teardown <command>`     |                                     | Run for each worker when it ends, whatever the reason, before its directory is removed.                                            |
| `--port <name>`            |                                     | Reserve a free TCP port for each worker; repeat it for more.                                                                       |
| `--timeout <n>`            | `300`                               | The seconds that each `--before`, `--setup` and `--teardown` command may take.                                                     |
| `--lease <seconds>`        | `30`                                | How long the coordinator waits for a sign of life before it puts your batch back.                                                  |
| `--heartbeat <seconds>`    | `10`                                | How often to sign that your machine is alive. It must be shorter than the lease.                                                   |
| `--os <os>`                | this machine's                      | The operating system to present: `linux`, `macos`, `windows` or `any`. See [Operating System](#operating-system).                  |
| `--author <login>`         |                                     | Also help the pull requests of this login; repeat it. See [Which Runs](#which-runs).                                               |
| `--any-author`             |                                     | Help the pull requests of any author of the repository.                                                                            |
| `--include-default-branch` |                                     | Also help runs on the default branch, and runs of `push` and `workflow_dispatch`.                                                  |
| `--event <name>`           |                                     | Also help runs of this event, such as `schedule`; repeat it.                                                                       |
| `--yes`                    |                                     | Run without asking. Without it, the command asks before the first batch of each run, and refuses when the input is not a terminal. |
| `--once`                   |                                     | Help one run, then exit.                                                                                                           |

The command is the `run` input of the worker in the workflows at the run's commit, found by the coordinator's `--name`, with a runner's name expanded as the worker does. A worker that sets `serve` instead needs `--command`. A [custom runner](runners/custom.md) is read from that commit too. The commands run in the checkout of that commit, as `bored-ci run` does, with the batch's tasks as arguments and in `BORED_CI_TASKS`.

## Setup

A fresh checkout has no dependencies and no services. These options prepare the machine, with commands of your own, which run with the same [minimal environment](#security) as the batches.

Everything lives under the root, which is `~/.cache/bored-ci/work`, or `$XDG_CACHE_HOME/bored-ci/work` when that variable is set, or the local application data folder on Windows, unless `--root` says otherwise:

```text
<root>/<owner>-<repo>/<run id>/worker-<n>/checkout
<root>/<owner>-<repo>/<run id>/worker-<n>/home
```

Each directory that the command makes has a `.bored-ci-work` file, and the command deletes only directories that have it, so a directory that you made is never removed. It refuses a root that is `/`, your home directory or the current directory. The directories of a run go when the run ends or a worker leaves, unless you pass `--keep`; a kept run is replaced when the same run is helped again.

The order for a run is `--before`, once; then for each worker the checkout, `--setup`, the batches and `--teardown`, and then its directory is removed. The checkout and the commands run before you are asked, so that the question can show the command that the workflow of the commit gives, and the code of the commit runs only after you say yes, in `--setup` and the batches.

- `--before <command>` runs once for the run, before any worker checks out, such as to start a database container. If it fails, the run is not helped, and its output is printed.
- `--checkout <command>` replaces the built-in fetch of the commit. It must leave the run's commit checked out in `{dir}`. `--checkout none` skips it, and then `--dir <path>` names the existing directory to run in, which may contain `{index}` so that each worker has its own.
- After a checkout command or with `--dir`, the directory's `HEAD` must be the run's commit, or the command refuses.
- `--setup <command>` runs for each worker in its directory after its checkout, such as `npm ci`. If it fails, only that worker stops, with its output, and the others go on. It never registers with the queue, so it never takes a batch.
- `--teardown <command>` runs for each worker after it is done, has failed or was interrupted, also when its setup failed and on Ctrl-C. A failing teardown prints a warning and does not change the exit code.
- `--timeout <seconds>` limits each of `--before`, `--setup` and `--teardown`, 300 seconds by default. A command that takes longer is stopped with the processes that it started, and counts as failed.
- `--port <name>` reserves a TCP port for each worker, different for every worker, as `BORED_CI_PORT_<NAME>` (in upper case, with `-` as `_`) and as `{port.<name>}`. The command binds port 0, notes the port and releases it right before the worker's checkout, so another process can take it before your service binds it; start the service first thing, and pick another name or run again if that happens.

These placeholders work in `--checkout`, `--before`, `--setup`, `--teardown` and `--dir`, and are replaced once, so a value is never read for placeholders again. Paths are quoted for the shell in commands. A name after a dollar sign, such as `${HOME}`, is left to the shell, and an unknown name is an error.

| Placeholder     | Value                                   |
| --------------- | --------------------------------------- |
| `{dir}`         | The worker's checkout directory.        |
| `{sha}`         | The run's commit.                       |
| `{repository}`  | `owner/repo`.                           |
| `{index}`       | The worker's number, from 1.            |
| `{root}`        | The root.                               |
| `{home}`        | The worker's throwaway home directory.  |
| `{port.<name>}` | The port that `--port <name>` reserved. |

`--before` has only `{sha}`, `{repository}` and `{root}`, since it belongs to no worker. Every command prints its output with the worker's prefix, and the confirmation shows each of them before the first batch.

A laptop that helps the [Playwright demo](https://github.com/dblock/bored-ci/tree/main/demo/playwright) with two workers:

```console
$ npx bored-ci work dblock/example --workers 2 --yes \
    --setup 'cd demo/playwright && npm ci && npx playwright install chromium'
```

The command that runs a batch is the `run` input of the demo's worker at the run's commit, `cd demo/playwright && npx playwright test`, so the example does not give `--command`; give it to run something else. `--setup` runs in the checkout, so it changes into `demo/playwright` itself. The browsers go to the worker's home directory, which starts empty, so every run downloads them again; point `PLAYWRIGHT_BROWSERS_PATH` somewhere stable with `--env` to keep them.

What these options do not do: none of them sandboxes anything. `--before`, `--checkout`, `--setup`, `--teardown`, the batches and the commands that they start run as you, with your files and network. The environment is minimal, but the commands can still read what your account can read. The marker protects directories from deletion by this command, and does not stop a command from touching them. `--port` does not reserve a port for long, and `--timeout` does not limit the batches.

## Which Runs

By default, the local worker registers only with runs that you made, in pull requests, that are not on the default branch. A run qualifies only if all of these hold:

- Its event is `pull_request`.
- The author of the pull request and the user who started the run are your login, from `--login`, else the token.
- Its head branch is not the repository's default branch, which the local worker reads from GitHub rather than assuming `main`.

Every other run is skipped without a word, except that the waiting line counts them: `Skipped 3 run(s) that the filter does not select.` The local worker prints the effective filter when it starts. The options widen it:

- `--author <login>` adds a login whose pull requests, and runs, also qualify. Repeat it for more.
- `--any-author` accepts any author in the repository.
- `--include-default-branch` accepts the default branch, and adds the events `push` and `workflow_dispatch`, which is how runs on it start.
- `--event <name>` adds an event. Events other than `pull_request` have no pull request author, so the user who started the run must be an author that the filter allows.

A run must also have the endpoint of the coordinator that `--name` names, and its `allow` must list your login.

Runs of forks are always refused, whatever the options say: the local worker refuses a run whose commit comes from another repository than the one that you asked for, a run that GitHub says is of a fork, and a run whose coordinator publishes another repository. It also refuses a coordinator that publishes no commit.

## Operating System

The local worker registers with the operating system of the machine, from `process.platform`, or the one that `--os` gives. The summary and `bored-ci status` show it next to the job, as in `work (macOS)`, and the runner is the host name followed by the same. `--os any` shows `work (any OS)`.

Today this is for reporting. The queue has no way to give a task or a batch an operating system, so the local worker takes the next batch whatever it is, and an operating system that the run's matrix does not contain is allowed, since the laptop is extra capacity. Choosing batches by operating system would need the list command to tag tasks, the queue to keep the tags with the tasks and `TAKE` to skip the ones that do not match, which this version does not do.

## Several Workers

`--workers <n>` makes the machine several optional workers of the same run, which suits a machine with cores to spare. `--workers auto` takes half the cores, at least 1 and at most 8. A number must be a positive whole number, at most 64. Without the flag there is one worker, as before.

This is not the coordinator's `workers` input: that counts the jobs that the run depends on, and these workers are optional, so they never count toward it. More of them only make batches slightly smaller, as any extra worker does.

- The local worker finds the run, checks the filter, joins the tunnel and asks for confirmation once. Then it runs the workers in one process.
- Each worker gets its own checkout of the commit, in a directory of its own, so that the workers do not see each other's files. Each worker removes its directory when it ends, and all of them are gone after Ctrl-C.
- Each worker has its own connection, registration, heartbeat and batches. The summary shows them as `work #1 (macOS)`, `work #2 (macOS)` and so on, and the runner ends with the number too.
- Its output lines start with `[work #2]`, and each worker prints how many batches and tasks it ran when it ends.
- A worker that fails ends alone: it prints one line and the others go on. Its lease ends and the queue puts its batch back. When every worker fails, the command exits with the last error.
- Ctrl-C stops all of them: they take no more batches, each batch that is running is stopped and not reported, and the batches go back to the queue when their leases end.

Each worker's command gets, besides the [minimal environment](#security):

| Variable                | Value                                                                         |
| ----------------------- | ----------------------------------------------------------------------------- |
| `BORED_CI_WORKER_INDEX` | The worker's number, from 1 to the number of workers.                         |
| `TEST_ENV_NUMBER`       | The same number as a string, such as `1` for the first. `--env` overrides it. |
| `HOME` and `TMPDIR`     | An empty directory of its own, removed at the end.                            |
| `BORED_CI_PORT_<NAME>`  | A port that `--port <name>` reserved for this worker.                         |

`TEST_ENV_NUMBER` is the number itself, also for the first worker, where [parallel_tests](https://github.com/grosser/parallel_tests) leaves it empty, so that every worker's value tells it apart from the others. The two variables are set only when there are several workers.

A value of `--env` may contain `{index}`, which each worker replaces with its number, so that the workers do not share a database or a port:

```console
$ npx bored-ci work owner/repo --workers 3 --env DATABASE=app_test_{index}
```

The first worker gets `app_test_1`, the second `app_test_2`. A test command that already uses several cores needs few workers, since they compete for the same cores. Keep `standby` set: it matters more with several workers, since a laptop that sleeps leaves several batches in flight, and a worker that the run depends on must still be there to take them back.

## Security

The local worker runs the code of a commit on your machine. It is not a sandbox. The tests of that commit can read your files, use your network and do whatever your account may do. What the local worker does to limit that:

- It refuses forks, and any run of another repository than the one that you asked for. The code that it runs is code that someone with write access to the repository pushed, which is still code that you must trust: a pull request of a colleague is as safe as that colleague's laptop.
- It asks before the first batch of each run, and shows the repository, commit, command and run. Without `--yes`, it refuses to run when it cannot ask.
- It runs the command with a small environment: `PATH`, `LANG`, `LC_ALL` and `TERM` if you have them, `CI=true`, and `HOME` and `TMPDIR` set to an empty directory that it removes afterwards (unless `--keep`), plus what `--env` gives. It does not pass your own environment, so your tokens, cloud credentials and `SSH_AUTH_SOCK` do not reach the command by the usual variables. Tools that keep caches in `HOME` start cold; point them elsewhere with `--env`. Code that reads files by absolute path, such as `~/.ssh` through the user database, still can.
- The checkout is in a directory of its own under the root, with exactly one commit with the built-in fetch, and the command runs in it. Nothing stops the command from leaving it.
- Your GitHub token goes to GitHub's API alone. The gate sees only a signature of your ssh key, for one connection to one gate.

Run `bored-ci work` in a container or a virtual machine when you need more than that, such as one that has the Docker socket and nothing of your home directory. Do not set `allow` in workflows that run pull requests from forks.

## Limits

- It helps the queue of workers that name no queue, and only runs with `list`, `run` and `workers`-style workers; a worker that names a queue has no local worker yet.
- Each worker runs one batch at a time, with one process, and reproduction commands in the summary are those of its command.
- Submodules and Git LFS files are not fetched.
- Tasks that finally fail on it fail the coordinator, since no worker job reports them.
- The tunnel closes when the run's does, and the local worker then stops with an error that says so.
- It needs bash, so it runs on Linux and macOS, and on Windows with a bash on the path.

## Demo

The `Demo Local Worker` workflow runs [`demo/local-worker`](../demo/local-worker), twelve Vitest files that take 2, 8 and 20 seconds, 120 seconds in all, on one coordinator and one hosted worker. Its coordinator allows `dblock`, and it runs for pull requests that change `demo/local-worker`, so a laptop that runs `bored-ci work` while it is in progress takes a share of the files, and the run ends sooner. Other pull requests do not start it, and it is also available on demand.

![In one terminal the laptop waits for a pull request; in another a change is pushed and opened as a pull request; the laptop takes tasks of the run and the report lists it next to the hosted worker.](https://github.com/user-attachments/assets/cd009096-6daf-499d-ae8f-cb9590e66a42)

The recording has two terminals. In the first, the laptop runs `bored-ci work dblock/bored-ci`, with no option: the default filter is the pull requests of the logged-in user, and the worker's command installs Vitest when its directory has none. In the second, a change to a test is committed, pushed to a branch and opened as a pull request, a run of the workflow starts, and the laptop picks it up, asks for confirmation, runs its share of the tasks and waits for the next run. After the run, `bored-ci status` lists the hosted worker and the laptop with their tasks. The recording hides the waits, as [its README](media/local-worker/README.md) says, and shows the host name `laptop` in place of the machine's own.

The runs of the demo took this long. Each row is one run, so the numbers are samples, not averages. The first five started from a temporary `push` trigger and used `--workers 2`; the last two are the flow of the recording, with the plain command and one laptop worker.

| Laptop    | Run time | Tasks of the hosted worker | Tasks of the laptop |
| --------- | -------- | -------------------------- | ------------------- |
| none      | 2m52s    | 12                         | 0                   |
| none      | 2m42s    | 12                         | 0                   |
| 2 workers | 1m45s    | 6                          | 6                   |
| 2 workers | 1m24s    | 3                          | 9                   |
| 2 workers | 1m30s    | 4                          | 8                   |
| 1 worker  | 1m57s    | 7                          | 5                   |
| 1 worker  | 1m59s    | 6                          | 6                   |

The run time includes about 28 seconds that the jobs spend building the actions before the queue is ready. The laptop joined while the run was in progress and ran 5 to 9 of the 12 files. The numbers come from one machine on one day, and the laptop's share depends on when it joins.
