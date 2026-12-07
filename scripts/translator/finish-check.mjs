// The translator's finish line. Every check must pass before a change counts as done:
//   npm test; every test line retyped gives the same English and no English carries a dictionary note (invariance);
//   both score sets, with and without the hand tables, lose no exact line and no chrF against the last passing run;
//   the gold (UD test sets) loses nothing; every sweep sentence is accepted; the work is committed and pushed.
// On a pass the scores and gold become the new baseline (a ratchet) and the state is stamped, so the Stop hook
// (scripts/translator/stop-hook.sh) lets the session end.
//   node scripts/translator/finish-check.mjs [--no-git]
import { execSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, '.cache');
const BASE = path.join(CACHE, 'finish-base.json');
const S = 'scripts/translator';
const failures = [];
const run = (cmd, env = {}) => spawnSync('sh', ['-c', cmd], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 1 << 28 });

/** The state a pass is stamped with: the commit and every uncommitted change to the translator. */
export function stateStamp() {
  const head = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  const diff = execSync('git status --porcelain -- server scripts/translator test public/js/lib && git diff HEAD -- server scripts/translator test public/js/lib', { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  const untracked = execSync('git ls-files --others --exclude-standard -- server scripts/translator test public/js/lib', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
    .map((f) => f + crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex')).join('\n');
  return crypto.createHash('sha1').update(head + diff + untracked).digest('hex');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : {};
  const next = {};

  const test = run('npm test 2>&1');
  if (test.status !== 0) failures.push(`npm test fails:\n${test.stdout.split('\n').filter((l) => /fail|✗|not ok|Error|expected/i.test(l)).slice(0, 15).join('\n')}`);

  const inv = run(`node ${S}/invariance.mjs 2>&1`).stdout;
  const differ = Number(/(\d+) of \d+ retyped lines differ/.exec(inv)?.[1] ?? NaN);
  const notes = Number(/(\d+) English lines carry a dictionary note/.exec(inv)?.[1] ?? NaN);
  if (differ !== 0 || notes !== 0) failures.push(`invariance: ${differ} retyped lines differ, ${notes} dictionary notes\n${inv.split('\n').slice(0, 12).join('\n')}`);

  for (const [name, env, set] of [['site', {}, 'en'], ['site-audit', {}, 'audit'], ['engine', { NO_TABLES: '1' }, 'en'], ['engine-audit', { NO_TABLES: '1' }, 'audit']]) {
    run(`node ${S}/score.mjs ${S}/udpipe-en.mjs ${set === 'audit' ? '--set audit ' : ''}--show 0`, env);
    const file = path.join(CACHE, `translator-score-udpipe-en${set === 'audit' ? '-audit' : ''}.json`);
    const now = JSON.parse(fs.readFileSync(file, 'utf8'));
    next[name] = { mean: now.mean, exact: now.rows.filter((r) => r.score >= 100).map((r) => r.latin) };
    const was = base[name];
    if (!was) continue;
    const lost = was.exact.filter((l) => !next[name].exact.includes(l));
    if (lost.length) failures.push(`${name}: ${lost.length} line(s) no longer exact:\n  ${lost.map((l) => `${l}\n     got: ${now.rows.find((r) => r.latin === l)?.out}`).join('\n  ')}`);
    if (now.mean < was.mean - 0.05) failures.push(`${name}: chrF ${now.mean.toFixed(1)} below ${was.mean.toFixed(1)}`);
  }

  next.gold = {};
  for (const set of ['proiel-test', 'perseus-test']) {
    const out = run(`FULL=1 node ${S}/eval-analysis.mjs ${set} 2>&1`).stdout;
    const row = /^judged\s+(.*)$/m.exec(out)?.[1].trim().split(/\s+/).map(Number);
    if (!row || row.some(Number.isNaN)) { failures.push(`gold ${set}: no result\n${out.slice(-600)}`); continue; }
    next.gold[set] = row;
    const was = base.gold?.[set];
    const names = ['pos', 'case', 'verb form', 'lemma', 'UAS', 'LAS', 'root'];
    if (was) row.forEach((v, i) => { if (v < was[i] - 0.05) failures.push(`gold ${set}: ${names[i]} ${v} below ${was[i]}`); });
  }

  const sweep = run(`node ${S}/sweep.mjs 2>&1`);
  if (sweep.status !== 0) {
    const lines = sweep.stdout.trim().split('\n');
    failures.push(`sweep: ${lines.at(-1)}\n${lines.filter((l) => l.startsWith('✗')).slice(0, 40).join('\n')}`);
  }

  if (!process.argv.includes('--no-git')) {
    const dirty = execSync('git status --porcelain -- server scripts test public appscript README.md CLAUDE.md LESSONS.md', { cwd: ROOT, encoding: 'utf8' }).trim();
    if (dirty) failures.push(`not committed:\n${dirty.split('\n').slice(0, 10).join('\n')}`);
    run('git fetch -q origin main');
    const ahead = execSync('git rev-list --count origin/main..HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
    if (ahead !== '0') failures.push(`${ahead} commit(s) not pushed (and so not published): push, deploy, publish to jsDelivr and Firebase`);
  }

  if (failures.length) {
    console.log(`TRANSLATOR NOT DONE (${failures.length} failing):\n\n${failures.join('\n\n')}`);
    process.exit(1);
  }
  fs.writeFileSync(BASE, JSON.stringify(next, null, 1));
  fs.writeFileSync(path.join(CACHE, 'finish-check.stamp'), stateStamp());
  console.log('translator checks all pass');
}
