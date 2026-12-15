import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { badgeOf, scoreLines, evalLines, main, parseArgs, siteOf } from '../lib/sitescore.mjs';

test('reads a command, a website and its flags', () => {
  assert.deepEqual(parseArgs(['acme.com', '--min-score', '60', '--json']), { command: 'score', website: 'acme.com', flags: { 'min-score': '60', json: true } });
  assert.deepEqual(parseArgs(['eval', 'acme.com', '--goal', 'Do they ship to Ontario?', '--require-done']).flags, { goal: 'Do they ship to Ontario?', 'require-done': true });
  assert.equal(parseArgs(['badge', 'acme.com']).command, 'badge');
  assert.equal(parseArgs(['--min-score', '60', 'acme.com']).website, 'acme.com');
});

test('takes a website in any form', () => {
  assert.equal(siteOf('https://www.Acme.com/pricing?x=1'), 'acme.com');
  assert.equal(siteOf('shop.acme.co.uk'), 'shop.acme.co.uk');
});

test('writes the badge for a README', () => {
  assert.equal(badgeOf('acme.com').markdown, '[![Agent readiness for acme.com](https://agentportals.com/badge/acme.com.svg)](https://agentportals.com/score/acme.com)');
});

test('prints a score with what fails', () => {
  const lines = scoreLines({ domain: 'acme.com', index: null, quickest: { title: 'Add llms.txt', how: 'Publish it.' }, check: { score: 42, grade: 'D', grade_line: 'Hard for agents', level: 1, level_name: 'Visible', checks: [{ name: 'Sitemap', status: 'fail', fix: 'Publish one' }, { name: 'Readable', status: 'pass', fix: null }] } });
  assert.equal(lines[0], 'acme.com: 42/100, grade D (Hard for agents), level 1 Visible');
  assert.ok(lines.includes('    ✗ Sitemap: Publish one'));
  assert.ok(!lines.some((l) => l.includes('Readable')));
});

test('prints an eval step by step', () => {
  const run = (o) => ({ outcome: 'Done in 1 step', flags: [], steps: [{ n: 1, kind: 'fetch', input: 'https://acme.com/pricing', failed: false }], reason: 'Found it.', next_fix: null, ...o });
  const lines = evalLines({ task_name: 'Find pricing', domain: 'acme.com', website: run({}), booth: run({ outcome: 'Gave up after 0 steps', flags: ['no_booth'], steps: [] }), replay: 'https://agentportals.com/evals/x' });
  assert.deepEqual(lines.slice(0, 3), ['Find pricing on acme.com', 'On the website: Done in 1 step', '  1. fetch https://acme.com/pricing']);
  assert.ok(lines.includes('On the portal: Gave up after 0 steps [no_booth]'));
});

test('refuses what is not a website, and helps', async () => {
  const out = [];
  const err = [];
  assert.equal(await main(['nonsense'], (s) => out.push(s), (s) => err.push(s)), 2);
  assert.match(err[0], /Give a website/);
  assert.equal(await main(['help'], (s) => out.push(s), () => {}), 0);
  assert.match(out.at(-1), /sitescore <website>/);
  for (const argv of [[], ['--help'], ['-h']]) {
    assert.equal(await main(argv, (s) => out.push(s), () => {}), 0);
    assert.match(out.at(-1), /sitescore <website>/);
  }
});

test('refuses a minimum score that is not one, and says its version', async () => {
  const err = [];
  assert.equal(await main(['acme.com', '--min-score', 'sixty'], () => {}, (s) => err.push(s)), 2);
  assert.match(err[0], /--min-score is a number from 0 to 100/);
  const out = [];
  assert.equal(await main(['version'], (s) => out.push(s), () => {}), 0);
  assert.equal(await main(['--version'], (s) => out.push(s), () => {}), 0);
  assert.equal(out[1], out[0]);
  assert.match(out[0], /^\d+\.\d+\.\d+$/);
});

test('ends quietly when its reader stops early', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../bin/sitescore.mjs', import.meta.url)), 'help'], { stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.destroy();
  let err = '';
  child.stderr.on('data', (d) => (err += d));
  const code = await new Promise((r) => child.on('close', r));
  assert.equal(err, '');
  assert.equal(code, 0);
});
