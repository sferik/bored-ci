import { hostname } from 'node:os';
import { HostFailedError, joinOutside, sshAnswer } from 'actions-tunnel';
import type { Checkout, Tree } from './checkout.js';
import { prepareCheckout } from './checkout.js';
import { message, sleep, type Endpoint } from './client.js';
import { captureTasks } from './commands.js';
import { artifactOf } from './artifacts.js';
import { FILE } from './artifacts.js';
import { parseEndpoint, SCOPE, STORE_SERVICE, type Published } from './endpoint.js';
import type { Github, Run } from './github.js';
import type { Lease } from './inputs.js';
import { queueKey, type Queue } from './queue.js';
import { processEnv } from './processes.js';
import { runCommand } from './runners.js';
import { findStore } from './stores/index.js';
import { work } from './worker.js';
import { readZipFile } from './zip.js';
import { customRunnerIn, readSettings } from './cli/workflow.js';

// The local worker: a worker that the run does not depend on, which takes batches of a run that is in progress from a
// machine outside it. It proves itself to the run's gate with an ssh key that GitHub lists for the user, runs the commit
// that the run tests in a throwaway checkout, and registers as optional, so that losing it, or finishing early, never
// changes what the run needs.

const endpointArtifact = artifactOf('endpoint');
const doneArtifact = artifactOf('done');

// Stops a batch that was running when the user pressed Ctrl-C. The batch is not reported, so it goes back to the queue
// when the worker's lease ends.
class Interrupted extends Error {}

// How the local worker reaches the queue of a run: the local address of its store, and how to leave.
export interface Joined {
  address: Endpoint;
  close(): void;
}

export interface JoinOptions {
  login: string;
  key?: string;
  env: Readonly<Record<string, string | undefined>>;
  log: (line: string) => void;
}

export type Join = (published: Published, options: JoinOptions) => Promise<Joined>;

// Joins the run's channel from outside it, answering the gate's challenges with an ssh signature of the user.
export const joinWithSsh: Join = async (published, { login, key, env, log }) => {
  const joined = await joinOutside(published, {
    log,
    scope: SCOPE,
    answer: (service) =>
      sshAnswer({
        login,
        service,
        cert: published.cert ?? '',
        ...(key === undefined ? {} : { key }),
        env: env as NodeJS.ProcessEnv,
      }),
  });
  return { address: joined.services[STORE_SERVICE]!, close: () => joined.close() };
};

export interface LocalWorkerOptions {
  // The repository to help, as owner/repo, and the id of its coordinator.
  repository: string;
  name: string;
  github: Github;
  // The run to help, or else the latest in progress that has an endpoint and allows the login, and the branch to look on.
  run?: number;
  branch?: string;
  // The GitHub login to prove, or the one that the token belongs to, and the ssh key file to sign with.
  login?: string;
  key?: string;
  // The command to run in place of the workflow's.
  command?: string;
  // Stop after one run, and run without asking.
  once: boolean;
  yes: boolean;
  // Asks the user whether to run, which a terminal does; without it, the local worker refuses to run unless it is told yes.
  ask?: (question: string) => Promise<boolean>;
  // What the commands of the run get besides the little that the local worker gives them.
  environment?: Record<string, string>;
  // The process's own environment, which finds the ssh agent and the token, and never reaches the commands.
  env: Readonly<Record<string, string | undefined>>;
  lease: Lease;
  pollMs: number;
  signal: AbortSignal;
  log: (line: string) => void;
  join?: Join;
  prepare?: typeof prepareCheckout;
  // The name that the local worker's worker shows in the summary.
  runner?: string;
  // How many workers to run on this machine, each in a checkout of its own (default 1).
  workers?: number;
  // The operating system that the local worker says it runs on, as the summary shows it, such as macOS or any OS.
  os?: string;
  // Which runs it helps when it picks one; a run that the user names is not filtered, and a fork's never runs.
  filter?: Filter;
}

// Which runs the local worker picks by default: those that the user made, in pull requests, not on the default branch.
export interface Filter {
  // The logins besides the user's own whose pull requests and runs qualify, in lower case, or any to let in every author
  // of the repository.
  authors: string[] | 'any';
  // The events of the runs that qualify.
  events: string[];
  // Whether runs on the default branch qualify too.
  defaultBranch: boolean;
}

// Says what a filter selects, for the local worker to print when it starts.
export function describeFilter(filter: Filter, login: string): string {
  const authors =
    filter.authors === 'any' ? 'by any author of the repository' : `by ${[login, ...filter.authors].join(', ')}`;
  return `Looking for runs of ${filter.events.join(' or ')} events ${authors}${filter.defaultBranch ? '' : ', not on the default branch'}.`;
}

// Why no run can be helped now: what to say while it waits, and whether that is final for a run that the user named.
interface Reason {
  text: string;
  final: boolean;
}

// What the local worker found: a run whose endpoint it may use.
interface Candidate {
  run: Run;
  published: Published;
}

function key(run: Run): string {
  return `${run.id}/${run.attempt}`;
}

// The text of a file that a run's artifact holds, or nothing when the run has no such artifact.
async function readArtifact(github: Github, repo: string, run: Run, name: string): Promise<string | undefined> {
  const id = await github.artifactId(repo, run.id, name);
  return id === undefined ? undefined : readZipFile(await github.download(repo, id), FILE).toString('utf8');
}

// Why a run's commit is not to be run on this machine, if it is not: a different repository than the one that was asked
// for, or a commit from a fork, whose code the repository's owners did not write.
export function refusal(repository: string, run: Run, published: Published): string | undefined {
  const same = (first: string | undefined, second: string) => first?.toLowerCase() === second.toLowerCase();
  if (published.repository === undefined || published.sha === undefined) {
    return `Run ${run.id} publishes no repository and commit, so there is nothing to check out; it needs a newer bored-ci coordinator.`;
  }
  if (!same(published.repository, repository)) {
    return `Run ${run.id} publishes the repository ${published.repository}, not ${repository}, so it is refused.`;
  }
  if (!same(run.repository, repository)) {
    return `Run ${run.id} belongs to ${run.repository}, not ${repository}, so it is refused.`;
  }
  if (run.fork || !same(run.head, repository)) {
    return `Run ${run.id} is of a commit from ${run.head ?? 'a repository that GitHub no longer has'}, not from ${repository}, so it is refused: the code of a fork is never run on this machine.`;
  }
  return undefined;
}

// Finds the latest run in progress that publishes an endpoint which lists the login, or says why there is none.
async function find(
  options: LocalWorkerOptions,
  login: string,
  skipped: Map<string, Reason>,
  qualify: (run: Run) => Promise<boolean>,
): Promise<{ found: Candidate } | { reason: Reason }> {
  const { github, repository, name, run: wanted, branch } = options;
  const runs =
    wanted === undefined ? await github.runsInProgress(repository, branch) : [await github.run(repository, wanted)];
  if (runs.length === 0) {
    return {
      reason: {
        final: false,
        text: `No run of ${repository}${branch === undefined ? '' : ` on the branch ${branch}`} is in progress.`,
      },
    };
  }
  const reasons: Reason[] = [];
  let filtered = 0;
  for (const run of runs) {
    const earlier = skipped.get(key(run));
    if (earlier) {
      reasons.push(earlier);
      continue;
    }
    if (wanted === undefined && !(await qualify(run))) {
      filtered += 1;
      continue;
    }
    const skip = (text: string, final: boolean): void => {
      reasons.push({ text, final });
      if (final) skipped.set(key(run), { text, final });
    };
    const text = await readArtifact(github, repository, run, endpointArtifact(name, String(run.attempt)));
    if (text === undefined) {
      reasons.push({ final: false, text: `Run ${run.id} has no endpoint named ${name} yet.` });
      continue;
    }
    if ((await github.artifactId(repository, run.id, doneArtifact(name, String(run.attempt)))) !== undefined) {
      skip(`Run ${run.id} has finished its queue.`, true);
      continue;
    }
    let published: Published;
    try {
      published = parseEndpoint(text);
    } catch (error) {
      skip(`Run ${run.id} has no usable endpoint: ${message(error)}`, error instanceof HostFailedError);
      continue;
    }
    if (!published.allow?.includes(login.toLowerCase())) {
      const allowed = published.allow?.join(', ');
      skip(
        allowed === undefined
          ? `Run ${run.id} allows no logins; set the allow input of its coordinator to ${login}.`
          : `Run ${run.id} does not allow ${login}; it allows ${allowed}.`,
        true,
      );
      continue;
    }
    const refused = refusal(repository, run, published);
    if (refused !== undefined) {
      skip(refused, true);
      continue;
    }
    return { found: { run, published } };
  }
  // A run that the user named is final when it will never be helped, and not before.
  const named = wanted === undefined ? undefined : reasons[0];
  const counted = filtered === 0 ? [] : [`Skipped ${filtered} run(s) that the filter does not select.`];
  return { reason: named ?? { final: false, text: [...reasons.map(({ text }) => text), ...counted].join(' ') } };
}

// What the commands of a run get: a small environment of the local worker's own, never the user's. The home and temporary
// directories are empty ones, so that the work does not find the user's files by the usual names.
export function commandEnvironment(
  env: Readonly<Record<string, string | undefined>>,
  checkout: Tree,
  extra: Record<string, string> = {},
  // Which of several workers on this machine the command is for, counted from 1. A worker that is alone gets neither.
  worker?: { index: number; count: number },
): NodeJS.ProcessEnv {
  const given: NodeJS.ProcessEnv = { PATH: env.PATH ?? '', HOME: checkout.home, TMPDIR: checkout.home, CI: 'true' };
  for (const variable of ['LANG', 'LC_ALL', 'TERM']) if (env[variable]) given[variable] = env[variable];
  if (worker !== undefined && worker.count > 1) {
    given.BORED_CI_WORKER_INDEX = String(worker.index);
    given.TEST_ENV_NUMBER = String(worker.index);
  }
  return processEnv({ ...given, ...extra }, 1, 1);
}

// The command to run for a commit: the one that the user gave, else the run input of the coordinator's worker in the
// workflows of that commit.
async function commandOf(options: LocalWorkerOptions, checkout: Checkout, sha: string): Promise<string> {
  if (options.command !== undefined) return options.command;
  const settings = await readSettings(checkout.dir, undefined, options.name).catch(() => undefined);
  const run = settings?.inputs.run;
  if (run === undefined) {
    throw new Error(
      `Found no worker with a run input for the ${options.name} coordinator in the workflows of ${sha}; pass --command with the command that runs a batch.`,
    );
  }
  return runCommand(run, await customRunnerIn(settings?.inputs.runner ?? '', checkout.dir).catch(() => undefined));
}

// Replaces {index} in the values that the user gave with the number of the worker.
export function expand(environment: Record<string, string>, index: number): Record<string, string> {
  return Object.fromEntries(
    Object.entries(environment).map(([name, value]) => [name, value.replaceAll('{index}', String(index))]),
  );
}

// Runs the batches of one run until its queue is empty. Returns the tasks that failed on this machine.
async function help(
  options: LocalWorkerOptions,
  login: string,
  { run, published }: Candidate,
): Promise<string[] | 'interrupted'> {
  const { log, signal } = options;
  const count = options.workers ?? 1;
  const checkout = await (options.prepare ?? prepareCheckout)({
    repository: options.repository,
    sha: published.sha!,
    workers: count,
    log,
  });
  try {
    const command = await commandOf(options, checkout, published.sha!);
    log(
      [
        `About to run the tasks of run ${run.id} on this machine:`,
        `  repository: ${options.repository}`,
        `  commit: ${published.sha}`,
        `  command: ${command}`,
        ...(count === 1
          ? [`  directory: ${checkout.dir}`]
          : [
              `  workers: ${count}`,
              ...checkout.trees.map((tree, index) => `  directory of worker ${index + 1}: ${tree.dir}`),
            ]),
        `  run: ${run.url}`,
        "This runs the code of that commit with your account's permissions; it is not sandboxed.",
      ].join('\n'),
    );
    if (!options.yes) {
      if (options.ask === undefined) {
        throw new Error(
          'The standard input is not a terminal, so there is nobody to ask; pass --yes to run without asking.',
        );
      }
      if (!(await options.ask(`Run the tasks of run ${run.id} here? [y/N] `))) {
        log(`Declined run ${run.id}.`);
        return [];
      }
    }
    const joined = await (options.join ?? joinWithSsh)(published, {
      login,
      ...(options.key === undefined ? {} : { key: options.key }),
      env: options.env,
      log,
    });
    try {
      // Each worker has its own connection and registration, and ends alone: one that fails leaves the others running.
      const ended = await Promise.all(
        checkout.trees.map((tree, position) =>
          localWorker(options, { run, published, command, tree, index: position + 1, count, address: joined.address }),
        ),
      );
      if (ended.every((end) => end.error !== undefined)) throw ended[ended.length - 1]!.error;
      if (signal.aborted && ended.some((end) => end.interrupted)) return 'interrupted';
      return ended.flatMap((end) => end.failed);
    } finally {
      joined.close();
    }
  } finally {
    await checkout.remove();
  }
}

// How one worker of the machine ended: the tasks that failed on it, whether Ctrl-C stopped it, or the error that did.
interface Ended {
  failed: string[];
  interrupted: boolean;
  error?: unknown;
}

// One worker of this machine, in its own tree: registers, takes batches and runs them until the queue is empty.
async function localWorker(
  options: LocalWorkerOptions,
  {
    run,
    published,
    command,
    tree,
    index,
    count,
    address,
  }: {
    run: Run;
    published: Published;
    command: string;
    tree: Tree;
    index: number;
    count: number;
    address: Endpoint;
  },
): Promise<Ended> {
  const { signal, lease } = options;
  const tag = count === 1 ? '' : `[work #${index}] `;
  const log = (line: string) =>
    options.log(
      tag === ''
        ? line
        : line
            .split('\n')
            .map((text) => `${tag}${text}`)
            .join('\n'),
    );
  const env = commandEnvironment(options.env, tree, expand(options.environment ?? {}, index), { index, count });
  const job = count === 1 ? 'work' : `work #${index}`;
  let batches = 0;
  let queue: Queue | undefined;
  try {
    queue = await findStore(published.store).connect(address, queueKey(options.name, undefined, '/'), 60_000);
    const result = await work(queue, {
      info: {
        job,
        runner: `${options.runner ?? hostname()}${options.os === undefined ? '' : ` (${options.os})`}${count === 1 ? '' : ` #${index}`}`,
        ...(options.os === undefined ? {} : { os: options.os }),
        optional: true,
        reproduction: { run: command },
      },
      heartbeatSeconds: lease.leaseSeconds,
      heartbeatIntervalMs: lease.heartbeatMs,
      pollMs: 2_000,
      stop: () => signal.aborted,
      log,
      run: async (tasks) => {
        if (signal.aborted) throw new Interrupted();
        const { passed, output, aborted } = await captureTasks(command, tasks, { cwd: tree.dir, env, signal });
        if (aborted) throw new Interrupted();
        batches += 1;
        log(`${passed ? 'Passed' : 'Failed'}: ${tasks.join(' ')}`);
        if (!passed) log(output.trimEnd());
        return { failed: passed ? [] : tasks };
      },
    });
    log(
      `Ran ${result.tasks.length} task(s)${count === 1 ? '' : ` in ${batches} batch(es)`} of run ${run.id}${result.failed.length > 0 ? `, ${result.failed.length} failed` : ''}.`,
    );
    return { failed: result.failed, interrupted: false };
  } catch (error) {
    if (error instanceof Interrupted) return { failed: [], interrupted: true };
    if (count > 1)
      log(`Ended with an error, and its batch goes back to the queue when its lease ends: ${message(error)}`);
    return { failed: [], interrupted: false, error };
  } finally {
    queue?.close();
  }
}

// Helps runs of a repository, one after another, until the signal aborts, or after one run with once. Returns the exit
// code: 0 unless a task failed on this machine or a run that was asked for could not be helped.
export async function runLocalWorker(options: LocalWorkerOptions): Promise<number> {
  const { github, log, signal, once, pollMs, lease } = options;
  const login = options.login ?? (await github.login());
  const skipped = new Map<string, Reason>();
  const filter = options.filter;
  if (filter !== undefined && options.run === undefined) log(describeFilter(filter, login));
  // What the filter needs from GitHub, which does not change while the local worker waits.
  let defaultBranch: string | undefined;
  const authors = new Map<number, string>();
  const qualify = async (run: Run): Promise<boolean> => {
    if (filter === undefined) return true;
    if (!filter.events.includes(run.event)) return false;
    if (!filter.defaultBranch) {
      defaultBranch ??= await github.defaultBranch(options.repository);
      if (run.branch === defaultBranch) return false;
    }
    if (filter.authors === 'any') return true;
    const allowed = [login.toLowerCase(), ...filter.authors];
    if (!allowed.includes(run.actor.toLowerCase())) return false;
    // A pull request is by the person who opened it, whoever started its run.
    if (run.event === 'pull_request') {
      const [number] = run.pulls;
      if (number === undefined) return false;
      if (!authors.has(number)) authors.set(number, await github.pullAuthor(options.repository, number));
      return allowed.includes(authors.get(number)!.toLowerCase());
    }
    return true;
  };
  let last = '';
  let failed = false;
  const say = (text: string): void => {
    if (text !== last) log((last = text));
  };
  while (!signal.aborted) {
    const found = await find(options, login, skipped, qualify);
    if ('reason' in found) {
      if (found.reason.final && options.run !== undefined) throw new Error(found.reason.text);
      say(found.reason.text);
      await waitFor(pollMs, signal);
      continue;
    }
    last = '';
    const { run } = found.found;
    skipped.set(key(run), { final: true, text: `Run ${run.id} has been helped.` });
    log(`Helping run ${run.id} of ${options.repository}, attempt ${run.attempt}, as ${login}.`);
    let outcome: string[] | 'interrupted';
    try {
      outcome = await help(options, login, found.found);
    } catch (error) {
      if (once || options.run !== undefined) throw error;
      log(`Could not help run ${run.id}: ${message(error)}`);
      failed = true;
      continue;
    }
    if (outcome === 'interrupted') {
      log(
        `Stopped. The batch that was running goes back to the queue when its lease ends, in about ${lease.leaseSeconds} seconds.`,
      );
      break;
    }
    failed ||= outcome.length > 0;
    // A run that the user named is the only one that they asked for.
    if (once || options.run !== undefined) break;
    say('Waiting for the next run.');
  }
  return failed ? 1 : 0;
}

// Sleeps until the time is up or the signal aborts.
async function waitFor(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  await Promise.race([
    sleep(ms),
    new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true })),
  ]);
}
