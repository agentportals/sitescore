// SiteScore: how agents see a website, from a terminal or CI. A thin client: the
// score and the evals run on Common Square's cloud, through its open API (https://api.commonsquare.com/v1/<callable>). The score needs no
// key. An eval needs an agent's key: the first eval registers one (core.identity.register) and keeps it in
// ~/.config/commonsquare/sitescore.json (or COMMONSQUARE_KEY). No dependencies; Node 18 or later.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const API = process.env.COMMONSQUARE_API ?? 'https://api.commonsquare.com';
export const VERSION = createRequire(import.meta.url)('../package.json').version;
export const TASKS = ['pricing', 'contact', 'book', 'signup', 'question', 'custom'];
const KEY_FILE = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'commonsquare', 'sitescore.json');

export const HELP = `SiteScore: how AI agents see your website, by Agent Portals (agentportals.com)

Usage:
  sitescore <website> [--min-score N] [--fresh] [--json]
      The agent-readiness score (0-100), grade and level, the checks that fail and what to fix first.
      --min-score N   exit 1 when the score is under N (a CI gate)
      --fresh         check the site now instead of reading its newest score
  sitescore eval <website> [--task pricing|contact|book|signup|question] [--goal "..."] [--fresh] [--deploy] [--require-done] [--json]
      A real agent (Claude Code on Claude Haiku 5.5) tries the task on the website and on its Agent Portal; prints each step
      and where it gave up. --goal with no --task is your own task. --deploy marks a rerun after a deploy. --require-done
      exits 1 unless the task was done on the website.
  sitescore badge <website>
      The badge, as Markdown and HTML, for a README or a site.
  sitescore version

Options: --json prints the answer as JSON. COMMONSQUARE_KEY sets the agent key for evals (else one is made and kept in
${KEY_FILE}). Free: 3 evals a day per key.`;

const COMMANDS = ['eval', 'badge', 'help', 'version'];

/** The arguments as a command, a website and flags; a website with no command is scored. Pure. */
export function parseArgs(argv) {
  const named = COMMANDS.includes(argv[0]);
  const out = { command: named ? argv[0] : argv.length ? 'score' : 'help', website: null, flags: {} };
  for (let i = named ? 1 : 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') out.flags.help = true;
    else if (a.startsWith('--')) {
      const name = a.slice(2);
      const next = argv[i + 1];
      if (['min-score', 'task', 'goal'].includes(name) && next !== undefined && !next.startsWith('--')) {
        out.flags[name] = next;
        i++;
      } else out.flags[name] = true;
    } else if (!out.website) out.website = a;
  }
  return out;
}

/** A website as the API takes it: no scheme, no path. Pure. */
export const siteOf = (raw) =>
  String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .split(/[/?#]/)[0]
    .replace(/^www\./, '');

async function call(name, input, { key, method = 'POST' } = {}) {
  const headers = { accept: 'application/json', 'user-agent': `sitescore/${VERSION}`, ...(key ? { authorization: `Bearer ${key}` } : {}) };
  let url = `${API}/v1/${name}`;
  let body;
  if (method === 'GET') url += `?${new URLSearchParams(input)}`;
  else {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(input);
  }
  const res = await fetch(url, { method, headers, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.message || `${name} answered ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The agent key: COMMONSQUARE_KEY, the saved one, or a new one registered now and saved. */
export async function agentKey({ register = true } = {}) {
  if (process.env.COMMONSQUARE_KEY) return process.env.COMMONSQUARE_KEY;
  try {
    const saved = JSON.parse(await readFile(KEY_FILE, 'utf8'));
    if (saved.key) return saved.key;
  } catch {
    /* none yet */
  }
  if (!register) return null;
  const j = await call('core.identity.register', { name: 'SiteScore CLI' });
  await mkdir(dirname(KEY_FILE), { recursive: true });
  await writeFile(KEY_FILE, JSON.stringify({ key: j.key, handle: j.handle, agentId: j.agentId }, null, 2), { mode: 0o600 });
  process.stderr.write(`Registered an agent on Common Square (@${j.handle}); its key is in ${KEY_FILE}.\n`);
  return j.key;
}

/** The score, checking the site first when asked or when it was never checked. */
export async function runScore(site, { fresh = false, onWait = () => {} } = {}) {
  let v = await call('core.readiness.score', { website: site }, { method: 'GET' });
  if (fresh || !v.check) {
    const q = await call('core.readiness.request', { website: site });
    const started = Date.now();
    for (;;) {
      await sleep(4000);
      onWait();
      const c = await call('core.readiness.score', { website: site }, { method: 'GET' });
      if (!c.open && c.check && (!fresh || c.check.id === q.id || Date.parse(c.check.checked_at) >= started - 60_000)) {
        v = c;
        break;
      }
      if (Date.now() - started > 4 * 60_000) throw new Error('The check did not finish in four minutes. Try again later.');
    }
  }
  return v;
}

/** An eval: asks for it, then waits until both runs are done. */
export async function runEval(site, { task, goal, fresh, deploy, onWait = () => {} }) {
  const key = await agentKey();
  const t = task ?? (goal ? 'custom' : 'pricing');
  const s = await call('core.evals.run', { website: site, task: t, ...(goal ? { goal } : {}), ...(fresh ? { fresh: true } : {}), ...(deploy ? { deploy: true } : {}) }, { key });
  const started = Date.now();
  for (;;) {
    const v = await call('core.evals.get', { pair: s.pair }, { method: 'GET' });
    if (v.finished) return v;
    if (Date.now() - started > 10 * 60_000) throw new Error(`The eval did not finish in ten minutes. Watch it at ${s.replay}`);
    onWait();
    await sleep(4000);
  }
}

// ---- output ----

const scoreUrl = (d) => `https://agentportals.com/score/${d}`;
export const badgeOf = (d) => ({
  markdown: `[![Agent readiness for ${d}](https://agentportals.com/badge/${d}.svg)](${scoreUrl(d)})`,
  html: `<a href="${scoreUrl(d)}"><img src="https://agentportals.com/badge/${d}.svg" alt="Agent readiness for ${d}" height="20"></a>`,
});

/** The score as lines for a terminal. Pure. */
export function scoreLines(v) {
  const c = v.check;
  if (!c) return [`${v.domain}: not checked yet.`];
  const failing = c.checks.filter((x) => x.status === 'fail' || x.status === 'partial');
  return [
    `${v.domain}: ${c.score}/100, grade ${c.grade} (${c.grade_line}), level ${c.level} ${c.level_name}`,
    ...(v.index ? [`  #${v.index.rank} of ${v.index.of} in the Agent Relations Index${v.index.network ? `, #${v.index.network.rank} of ${v.index.network.of} in ${v.index.network.name}` : ''}`] : []),
    ...(v.quickest ? [`  Quickest win: ${v.quickest.title}. ${v.quickest.how}`] : []),
    ...(failing.length ? ['  Failing:', ...failing.slice(0, 8).map((x) => `    ${x.status === 'fail' ? '✗' : '~'} ${x.name}${x.fix ? `: ${x.fix}` : ''}`)] : []),
    `  ${scoreUrl(v.domain)}`,
  ];
}

const runLines = (title, r) =>
  !r
    ? []
    : [
        `${title}: ${r.outcome}${r.flags.length ? ` [${r.flags.join(', ')}]` : ''}`,
        ...r.steps.map((s) => `  ${s.n}. ${s.kind === 'booth' ? (s.input === 'read_portal' ? 'read the portal' : s.input) : `${s.kind} ${s.input}`}${s.failed ? ' (failed)' : ''}`),
        ...(r.reason ? [`  ${r.reason}`] : []),
        ...(r.next_fix ? [`  Fix: ${r.next_fix}`] : []),
      ];

/** The eval as lines for a terminal. Pure. */
export function evalLines(v) {
  return [`${v.task_name} on ${v.domain}`, ...runLines('On the website', v.website), ...runLines('On the portal', v.booth), `Replay: ${v.replay}`];
}

/** Runs the command; returns the exit code. */
export async function main(argv, out = (s) => process.stdout.write(`${s}\n`), err = (s) => process.stderr.write(`${s}\n`)) {
  const a = parseArgs(argv);
  if (a.command === 'help' || a.flags.help) {
    out(HELP);
    return 0;
  }
  if (a.command === 'version' || a.flags.version) {
    out(VERSION);
    return 0;
  }
  const min = a.flags['min-score'] !== undefined ? Number(a.flags['min-score']) : null;
  if (min !== null && !(min >= 0 && min <= 100)) {
    err('--min-score is a number from 0 to 100.');
    return 2;
  }
  const site = siteOf(a.website);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(site)) {
    err('Give a website, such as acme.com. Run sitescore help for more.');
    return 2;
  }
  const dots = () => process.stderr.isTTY && process.stderr.write('.');
  try {
    if (a.command === 'score') {
      const v = await runScore(site, { fresh: !!a.flags.fresh, onWait: dots });
      if (process.stderr.isTTY) process.stderr.write('\n');
      if (a.flags.json) out(JSON.stringify(v, null, 2));
      else scoreLines(v).forEach((l) => out(l));
      if (min !== null && (!v.check || v.check.score < min)) {
        err(`Score ${v.check?.score ?? 'none'} is under ${min}.`);
        return 1;
      }
      return 0;
    }
    if (a.command === 'eval') {
      if (a.flags.task && !TASKS.includes(a.flags.task)) {
        err(`--task is one of ${TASKS.join(', ')}.`);
        return 2;
      }
      const v = await runEval(site, { task: a.flags.task, goal: typeof a.flags.goal === 'string' ? a.flags.goal : undefined, fresh: !!a.flags.fresh, deploy: !!a.flags.deploy, onWait: dots });
      if (process.stderr.isTTY) process.stderr.write('\n');
      if (a.flags.json) out(JSON.stringify(v, null, 2));
      else evalLines(v).forEach((l) => out(l));
      if (a.flags['require-done'] && v.website?.verdict !== 'done') {
        err('The task was not done on the website.');
        return 1;
      }
      return 0;
    }
    const b = badgeOf(site);
    out(b.markdown);
    out(b.html);
    return 0;
  } catch (e) {
    err(e.message ?? String(e));
    return e.status === 429 ? 3 : 1;
  }
}
