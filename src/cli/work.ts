import { createInterface } from 'node:readline';
import { availableParallelism, hostname, platform } from 'node:os';
import { message } from '../client.js';
import { findToken, GithubApi, type Github } from '../github.js';
import { runLocalWorker as run, type LocalWorkerOptions, type Filter } from '../local-worker.js';
import { parseLease, parseName } from '../inputs.js';
import { UsageError, type Command, type Context } from './command.js';
import { integer, option } from './options.js';

const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

// What the command reaches outside itself, so that tests can stand in for it.
export interface WorkCommandDeps {
  // Reads GitHub with a token that is found when the command runs.
  github(context: Context): Promise<Github>;
  // The signal that stops the command, which is the user's Ctrl-C unless a test gives another.
  signal(): AbortSignal;
  // Asks a question of the user at a terminal, or nothing when there is none.
  ask(): ((question: string) => Promise<boolean>) | undefined;
  pollMs: number;
  // The number of cores of this machine, which --workers auto halves, unless a test gives another.
  cores?: () => number;
  // The run's local worker joins and checks out with these, unless a test gives others.
  join?: LocalWorkerOptions['join'];
  prepare?: LocalWorkerOptions['prepare'];
}

const OSES: Record<string, string> = { linux: 'Linux', macos: 'macOS', windows: 'Windows', any: 'any OS' };

// The name that the summary shows for an operating system that the user gave, or that Node reports for this machine.
export function parseOs(value: string): string {
  const key = ({ darwin: 'macos', win32: 'windows' } as Record<string, string>)[value] ?? value.toLowerCase();
  const found = Object.hasOwn(OSES, key) ? OSES[key] : undefined;
  if (found === undefined) throw new Error(`--os must be linux, macos, windows or any, not "${value}".`);
  return found;
}

export const MAX_WORKERS = 64;
const MAX_AUTO_WORKERS = 8;

// The number of workers that --workers asks for: a whole number up to 64, or auto for half the cores, from 1 to 8.
export function parseWorkers(value: string, cores: number): number {
  if (value === 'auto') return Math.min(Math.max(Math.floor(cores / 2), 1), MAX_AUTO_WORKERS);
  if (!/^[0-9]+$/.test(value) || Number(value) < 1) {
    throw new UsageError(`--workers must be a positive whole number or auto, not "${value}".`);
  }
  if (Number(value) > MAX_WORKERS) throw new UsageError(`--workers must be at most ${MAX_WORKERS}, not ${value}.`);
  return Number(value);
}

function environment(entries: unknown): Record<string, string> {
  const given: Record<string, string> = {};
  for (const entry of (entries ?? []) as string[]) {
    const [name, ...value] = entry.split('=');
    if (!name || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || value.length === 0) {
      throw new UsageError(`--env must be NAME=value, not "${entry}".`);
    }
    given[name] = value.join('=');
  }
  return given;
}

export function workCommand(deps: WorkCommandDeps): Command {
  return {
    summary: 'Take batches of a run in progress on this machine.',
    usage: `Usage: bored-ci work <owner/repo> [options]

Makes this machine one more, optional, worker of a run of the repository that is in progress. By default it helps only runs
of pull requests that you opened and started, not on the default branch. It finds the latest such run that has
the coordinator's endpoint and lists your GitHub login in its allow input, checks out that run's commit in a throwaway
directory, and runs batches there until the queue is empty. The run does not depend on it: if it stops, its batches go
back to the queue. It runs the code of that commit on this machine, which is not a sandbox, so use a container or a
virtual machine for code that you do not trust. It never runs the commits of forks.

The GitHub token comes from GITHUB_TOKEN or GH_TOKEN, else from the GitHub CLI, and goes to GitHub's API alone. The ssh key
that proves your login comes from ssh-agent, or from --key.

Options:
  --run <id>           The run to help (default the latest in progress that allows you).
  --branch <name>      Only look at the runs of this branch.
  --name <name>        The coordinator's id input, or else its name input (default bored-ci).
  --login <login>      The GitHub login to prove (default the one that the token belongs to).
  --key <file|name>    The ssh key to sign with: a key file, public or private, or the name or fingerprint of a key in
                       ssh-agent (default the first key of ssh-agent). The key is ssh-ed25519 or ssh-rsa.
  --command <command>  The command that runs a batch, in place of the run input of the workflow at that commit.
  --env <NAME=value>   A variable for the command, which gets only PATH, HOME, TMPDIR and CI otherwise. Repeat it for more.
  --workers <n|auto>   How many workers to run on this machine, each in a checkout of its own, up to 64 (default 1). auto is
                       half the cores, from 1 to 8. {index} in an --env value is the worker's number.
  --lease <seconds>    How long the coordinator waits for a sign of life before it puts your batch back (default 30).
  --heartbeat <seconds> How often to sign that this machine is alive; shorter than the lease (default 10).
  --os <os>            The operating system to present: linux, macos, windows or any (default this machine's). It shows in the
                       summary and does not choose tasks.
  --author <login>     Also help the pull requests of this login. Repeat it for more.
  --any-author         Help the pull requests of any author of the repository.
  --include-default-branch  Also help runs on the default branch, such as push and workflow_dispatch runs.
  --event <name>       Also help runs of this event, such as push. Repeat it for more.
  --yes                Run without asking. Without it, it asks before the first batch of each run, and refuses when
                       the standard input is not a terminal.
  --once               Help one run, then exit, instead of waiting for the next.
`,
    arguments: 1,
    options: {
      run: { type: 'string' },
      branch: { type: 'string' },
      name: { type: 'string', default: 'bored-ci' },
      login: { type: 'string' },
      key: { type: 'string' },
      command: { type: 'string' },
      env: { type: 'string', multiple: true },
      workers: { type: 'string', default: '1' },
      lease: { type: 'string', default: '30' },
      heartbeat: { type: 'string', default: '10' },
      os: { type: 'string' },
      author: { type: 'string', multiple: true },
      'any-author': { type: 'boolean', default: false },
      'include-default-branch': { type: 'boolean', default: false },
      event: { type: 'string', multiple: true },
      yes: { type: 'boolean', default: false },
      once: { type: 'boolean', default: false },
    },
    async run(values, context, [repository]) {
      if (repository === undefined || !REPOSITORY.test(repository)) {
        throw new UsageError(`Pass the repository as owner/repo, not "${repository ?? ''}".`);
      }
      const name = option(() => parseName(values.name as string));
      const lease = option(() => parseLease(values.lease as string, values.heartbeat as string));
      const wanted = values.run === undefined ? undefined : integer('run', values.run as string, 1);
      const workers = parseWorkers(values.workers as string, (deps.cores ?? availableParallelism)());
      const environmentOf = environment(values.env);
      const os = option(() =>
        parseOs(
          (values.os as string | undefined) ?? (['darwin', 'linux', 'win32'].includes(platform()) ? platform() : 'any'),
        ),
      );
      const includeDefault = values['include-default-branch'] === true;
      const filter: Filter = {
        authors:
          values['any-author'] === true
            ? 'any'
            : ((values.author ?? []) as string[]).map((login) => login.trim().toLowerCase()),
        events: [
          ...new Set([
            'pull_request',
            ...(includeDefault ? ['push', 'workflow_dispatch'] : []),
            ...((values.event ?? []) as string[]).map((event) => event.trim()),
          ]),
        ],
        defaultBranch: includeDefault,
      };
      const ask = deps.ask();
      if (values.yes !== true && ask === undefined) {
        throw new UsageError(
          'The standard input is not a terminal, so there is nobody to ask before it runs code; pass --yes to run without asking.',
        );
      }
      const github = await deps.github(context);
      const signal = deps.signal();
      const log = (line: string) => context.out(`${line}\n`);
      try {
        return await run({
          repository,
          name,
          github,
          once: values.once === true,
          yes: values.yes === true,
          env: context.env,
          lease,
          pollMs: deps.pollMs,
          workers,
          signal,
          log,
          environment: environmentOf,
          runner: hostname(),
          os,
          filter,
          ...(wanted === undefined ? {} : { run: wanted }),
          ...(values.branch === undefined ? {} : { branch: values.branch as string }),
          ...(values.login === undefined ? {} : { login: values.login as string }),
          ...(values.key === undefined ? {} : { key: values.key as string }),
          ...(values.command === undefined ? {} : { command: values.command as string }),
          ...(ask === undefined ? {} : { ask }),
          ...(deps.join === undefined ? {} : { join: deps.join }),
          ...(deps.prepare === undefined ? {} : { prepare: deps.prepare }),
        });
      } catch (error) {
        context.err(`${message(error)}\n`);
        return 1;
      }
    },
  };
}

// A question on the terminal, which is answered with y or yes, or nothing when the input is not a terminal.
export function terminalAsk(
  input: NodeJS.ReadableStream & { isTTY?: boolean },
  output: NodeJS.WritableStream,
): ((question: string) => Promise<boolean>) | undefined {
  if (!input.isTTY) return undefined;
  return (question) =>
    new Promise((resolve) => {
      const lines = createInterface({ input, output });
      lines.question(question, (answer) => {
        lines.close();
        resolve(/^y(es)?$/i.test(answer.trim()));
      });
    });
}

// Ctrl-C stops taking work; a second one leaves at once.
export function interrupt(target: NodeJS.EventEmitter, leave: (code: number) => void): AbortSignal {
  const controller = new AbortController();
  target.once('SIGINT', () => {
    controller.abort();
    target.once('SIGINT', () => leave(130));
  });
  return controller.signal;
}

export const localWorkerCommand = workCommand({
  github: async (context) =>
    new GithubApi({
      token: await findToken(context.env),
      ...(context.env.GITHUB_API_URL ? { apiUrl: context.env.GITHUB_API_URL } : {}),
    }),
  signal: () => interrupt(process, (code) => process.exit(code)),
  ask: () => terminalAsk(process.stdin, process.stdout),
  pollMs: 15_000,
});
