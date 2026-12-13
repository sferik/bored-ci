// Measures how long a request takes to go from a worker to a coordinator and back through the run's artifacts, with
// only the public API of @actions/artifact. Each worker uploads its requests under names that only it writes, the
// coordinator alone uploads replies, so no two jobs ever race for a name, and each reply artifact names the requests
// it answers, so that a worker downloads only the replies that hold its own.
import { DefaultArtifactClient } from '@actions/artifact';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const client = new DefaultArtifactClient();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const REQUEST = 'rpc-req-';
const REPLY = 'rpc-rep-';

// Times an action, returning its result and the milliseconds it took.
async function timed(action) {
  const start = Date.now();
  const value = await action();
  return { value, ms: Date.now() - start };
}

async function upload(name, content) {
  const dir = await mkdtemp(join(tmpdir(), 'rpc-'));
  try {
    await writeFile(join(dir, 'body.json'), JSON.stringify(content));
    await client.uploadArtifact(name, [join(dir, 'body.json')], dir, { retentionDays: 1 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// How many downloads found no artifact for an id that the list had just given, and were tried again.
export const notYet = { count: 0 };

// The list can name an artifact a moment before it can be downloaded, so a download that finds none tries again.
async function download(id) {
  const dir = await mkdtemp(join(tmpdir(), 'rpc-'));
  try {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await client.downloadArtifact(id, { path: dir });
        break;
      } catch (error) {
        if (attempt >= 10 || !String(error?.message).includes('No artifacts found')) throw error;
        notYet.count += 1;
        await sleep(500);
      }
    }
    return JSON.parse(await readFile(join(dir, 'body.json'), 'utf8'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function list() {
  return (await client.listArtifacts()).artifacts;
}

async function report(name, content) {
  await upload(`rpc-report-${name}`, content);
}

async function waitFor(start) {
  const late = Date.now() - start;
  if (late < 0) await sleep(-late);
  return { late: Math.max(late, 0), began: Date.now() };
}

// The coordinator: answers every request it finds, all those of one poll in one reply artifact, until it has answered
// as many as the workers send, or the deadline passes.
export async function serve({ start, expected, deadlineMs }) {
  const { late, began } = await waitFor(start);
  const deadline = began + deadlineMs;
  const answered = new Set();
  const cycles = [];
  const errors = [];
  let cycle = 0;
  while (answered.size < expected && Date.now() < deadline) {
    try {
      const listed = await timed(list);
      const pending = listed.value.filter((a) => a.name.startsWith(REQUEST) && !answered.has(a.name));
      if (pending.length === 0) {
        cycles.push({ at: Date.now() - began, artifacts: listed.value.length, listMs: listed.ms, handled: 0 });
        await sleep(250);
        continue;
      }
      const read = await timed(() => Promise.all(pending.map(async (a) => ({ a, body: await download(a.id) }))));
      cycle += 1;
      const keys = pending.map((a) => a.name.slice(REQUEST.length));
      const replies = Object.fromEntries(
        read.value.map(({ a, body }) => [a.name.slice(REQUEST.length), { echo: body }]),
      );
      // The name says which requests the reply answers: worker.sequence for each, joined with underscores.
      const name = `${REPLY}${cycle}-${keys.join('_')}`;
      const written = await timed(() => upload(name, replies));
      pending.forEach((a) => answered.add(a.name));
      cycles.push({
        at: Date.now() - began,
        artifacts: listed.value.length,
        listMs: listed.ms,
        downloadMs: read.ms,
        uploadMs: written.ms,
        handled: pending.length,
        nameLength: name.length,
      });
    } catch (error) {
      errors.push({ at: Date.now() - began, error: String(error?.message ?? error).slice(0, 300) });
      await sleep(1000);
    }
  }
  await report('coordinator', {
    late,
    answered: answered.size,
    expected,
    replies: cycle,
    cycles,
    errors,
    notYet: notYet.count,
  });
}

// A worker: sends its requests one at a time, each after a pause like that of running a batch, and waits for the reply.
export async function call({ worker, start, calls, pauseMs }) {
  const { late } = await waitFor(start);
  const results = [];
  const errors = [];
  for (let seq = 1; seq <= calls; seq += 1) {
    await sleep(Math.floor(Math.random() * pauseMs));
    const key = `${worker}.${seq}`;
    const sent = Date.now();
    try {
      const uploaded = await timed(() => upload(`${REQUEST}${key}`, { worker, seq, sent }));
      let polls = 0;
      let listMs = 0;
      let reply;
      while (!reply) {
        if (Date.now() - sent > 120_000) throw new Error(`no reply to ${key} within 120 seconds`);
        polls += 1;
        const listed = await timed(list);
        listMs += listed.ms;
        reply = listed.value.find((a) => a.name.startsWith(REPLY) && a.name.split('-').at(-1).split('_').includes(key));
        if (!reply) await sleep(250);
      }
      const read = await timed(() => download(reply.id));
      if (read.value[key]?.echo?.sent !== sent) throw new Error(`the reply to ${key} holds another request`);
      results.push({ seq, rttMs: Date.now() - sent, uploadMs: uploaded.ms, polls, listMs, downloadMs: read.ms });
    } catch (error) {
      errors.push({ seq, error: String(error?.message ?? error).slice(0, 300) });
    }
  }
  await report(`worker-${worker}`, { late, results, errors, notYet: notYet.count });
}

// Uploads tiny artifacts from one job until one fails or it has uploaded as many as asked, a few at once, to find
// whether a job may upload only so many.
export async function cap({ count, concurrency }) {
  let uploaded = 0;
  let failure;
  for (let i = 0; i < count && !failure; i += concurrency) {
    const batch = Array.from({ length: Math.min(concurrency, count - i) }, (_, j) => i + j);
    const settled = await Promise.allSettled(batch.map((n) => upload(`rpc-cap-${n}`, { n })));
    uploaded += settled.filter((s) => s.status === 'fulfilled').length;
    const rejected = settled.find((s) => s.status === 'rejected');
    if (rejected) failure = String(rejected.reason?.message ?? rejected.reason).slice(0, 300);
  }
  // Not as an artifact: the job may have no more to upload.
  return { asked: count, uploaded, failure };
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? undefined : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function describe(label, values) {
  return `${label}: p50 ${percentile(values, 0.5)}ms, p90 ${percentile(values, 0.9)}ms, max ${percentile(values, 1)}ms`;
}

// Reads every report, prints what it measured, and fails when a request went unanswered or a job started late.
export async function check({ workers, calls, capped }) {
  const reports = {};
  for (const a of (await list()).filter((a) => a.name.startsWith('rpc-report-'))) {
    reports[a.name.slice('rpc-report-'.length)] = await download(a.id);
  }
  const problems = [];
  const coordinator = reports.coordinator;
  if (!coordinator) problems.push('the coordinator sent no report');
  const workerReports = Object.entries(reports).filter(([name]) => name.startsWith('worker-'));
  if (workerReports.length !== workers) problems.push(`${workerReports.length} of ${workers} workers reported`);
  const rows = workerReports.flatMap(([, r]) => r.results);
  const failed = workerReports.flatMap(([name, r]) => r.errors.map((e) => `${name} #${e.seq}: ${e.error}`));
  if (rows.length !== workers * calls) problems.push(`${rows.length} of ${workers * calls} requests were answered`);
  problems.push(...failed);
  // The workers start together only if their runners came up before the start time.
  const lates = [coordinator, ...workerReports.map(([, r]) => r)].filter(Boolean).map((r) => r.late);
  console.log(`latest start after the start time: ${Math.max(...lates)}ms`);
  if (Math.max(...lates) > 0) problems.push('a job started after the start time, so the jobs did not run together');
  const retried = [coordinator, ...workerReports.map(([, r]) => r)].filter(Boolean).map((r) => r.notYet ?? 0);
  console.log(
    `downloads tried again because the artifact was listed but not ready: ${retried.reduce((a, b) => a + b, 0)}`,
  );

  console.log(
    describe(
      'round trip',
      rows.map((r) => r.rttMs),
    ),
  );
  console.log(
    describe(
      'worker upload',
      rows.map((r) => r.uploadMs),
    ),
  );
  console.log(
    describe(
      'worker list',
      rows.map((r) => r.listMs / r.polls),
    ),
  );
  console.log(
    describe(
      'worker download',
      rows.map((r) => r.downloadMs),
    ),
  );
  console.log(
    `polls per request: p50 ${percentile(
      rows.map((r) => r.polls),
      0.5,
    )}, max ${percentile(
      rows.map((r) => r.polls),
      1,
    )}`,
  );
  if (coordinator) {
    const busy = coordinator.cycles.filter((c) => c.handled > 0);
    console.log(
      `coordinator: ${coordinator.answered} of ${coordinator.expected} answered in ${coordinator.replies} replies`,
    );
    console.log(
      describe(
        'coordinator list',
        coordinator.cycles.map((c) => c.listMs),
      ),
    );
    console.log(
      describe(
        'coordinator download (per poll)',
        busy.map((c) => c.downloadMs),
      ),
    );
    console.log(
      describe(
        'coordinator upload',
        busy.map((c) => c.uploadMs),
      ),
    );
    console.log(
      `requests per reply: p50 ${percentile(
        busy.map((c) => c.handled),
        0.5,
      )}, max ${percentile(
        busy.map((c) => c.handled),
        1,
      )}`,
    );
    console.log(`longest reply name: ${Math.max(...busy.map((c) => c.nameLength))} characters`);
    // Whether listing slows as the run holds more artifacts.
    const first = coordinator.cycles.slice(0, 20).map((c) => c.listMs);
    const last = coordinator.cycles.slice(-20).map((c) => c.listMs);
    const most = Math.max(...coordinator.cycles.map((c) => c.artifacts));
    console.log(
      `coordinator list with few artifacts p50 ${percentile(first, 0.5)}ms, with up to ${most} p50 ${percentile(last, 0.5)}ms`,
    );
    if (coordinator.errors.length > 0) console.log('coordinator errors:', JSON.stringify(coordinator.errors, null, 2));
    problems.push(...coordinator.errors.map((e) => `coordinator: ${e.error}`));
  }
  if (capped)
    console.log(
      `cap: uploaded ${capped.uploaded} of ${capped.asked} from one job${capped.failure ? `, then: ${capped.failure}` : ''}`,
    );
  if (problems.length > 0) throw new Error(`${problems.length} problem(s):\n${problems.join('\n')}`);
  console.log('every request was answered');
}
