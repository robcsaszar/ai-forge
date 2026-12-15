#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const argv = process.argv.slice(2);
const has = flag => argv.includes(flag);
const arg = (flag, fallback = null) => {
  const i = argv.indexOf(flag);
  return i !== -1 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};

const USAGE = `Usage:
  node prior-guard.cjs --record <skill-dir> --prior <draft.md> [--model <name>] [--threshold 0.5]
  node prior-guard.cjs --check <skill-dir> [--strict]
  node prior-guard.cjs --release <skill-dir> --line <hash> --evidence <text>
  Common: [--state .ai-forge]
`;

const mode = ['--record', '--check', '--release'].find(has);
const skillDir = mode ? arg(mode) : null;
if (!mode || !skillDir) {
  process.stderr.write(USAGE);
  process.exit(2);
}
const stateDir = arg('--state', '.ai-forge');
const threshold = Number(arg('--threshold', '0.5'));
if (!(threshold > 0 && threshold <= 1)) {
  process.stderr.write('ARGUMENT ERROR: --threshold must be above 0 and at most 1.\n');
  process.exit(2);
}

function read(file, label) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (e) {
    process.stderr.write(`${label} ERROR: cannot read ${file} — ${e.message}\n`);
    process.exit(1);
    return '';
  }
}

const skillFile = path.join(skillDir, 'SKILL.md');
const skillText = read(skillFile, 'SKILL');
const nameMatch = skillText.match(/^name:\s*["']?([A-Za-z0-9._-]+)/m);
const skillName = nameMatch ? nameMatch[1] : path.basename(path.resolve(skillDir));
const recordFile = path.join(stateDir, 'protected', `${skillName}.json`);

const sha = text => crypto.createHash('sha256').update(text).digest('hex');
const normalize = line => line.toLowerCase().replace(/[*_>#|]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = line => new Set(normalize(line).match(/[a-z0-9][a-z0-9._/-]*/g) ?? []);
const literals = line => (line.match(/`[^`]+`/g) ?? []).map(s => s.slice(1, -1).toLowerCase());

function similarity(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function bodyLines(text) {
  const lines = text.split('\n');
  let start = 0;
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end !== -1) start = end + 1;
  }
  const out = [];
  for (let i = start; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || /^(```|---$|\|[\s:-]+\|)/.test(trimmed)) continue;
    if (/^#{1,6}\s/.test(trimmed)) continue;
    if (tokens(raw).size < 4) continue;
    out.push({ line_no: i + 1, text: trimmed, hash: sha(normalize(raw)).slice(0, 16) });
  }
  return out;
}

function writeRecord(record) {
  fs.mkdirSync(path.dirname(recordFile), { recursive: true });
  fs.writeFileSync(recordFile, `${JSON.stringify(record, null, 2)}\n`);
}

function loadRecord() {
  if (!fs.existsSync(recordFile)) return null;
  try {
    return JSON.parse(read(recordFile, 'RECORD'));
  } catch (e) {
    process.stderr.write(`RECORD ERROR: invalid JSON in ${recordFile} — ${e.message}\n`);
    process.exit(1);
    return null;
  }
}

if (mode === '--record') {
  const priorPath = arg('--prior');
  if (!priorPath) {
    process.stderr.write(USAGE);
    process.exit(2);
  }
  const priorText = read(priorPath, 'PRIOR');
  const priorLower = priorText.toLowerCase();
  const priorSets = priorText.split(/\n|(?<=[.!?])\s+/).map(tokens).filter(s => s.size > 0);
  const previous = loadRecord();
  const released = previous && Array.isArray(previous.released) ? previous.released : [];
  const releasedHashes = new Set(released.map(r => r.hash));
  const lines = [];
  for (const line of bodyLines(skillText)) {
    if (releasedHashes.has(line.hash)) continue;
    const set = tokens(line.text);
    const best = priorSets.reduce((max, s) => Math.max(max, similarity(set, s)), 0);
    const unknown = literals(line.text).filter(l => l.length > 2 && !priorLower.includes(l));
    if (best < threshold || unknown.length > 0) {
      lines.push({
        ...line,
        prior_similarity: Number(best.toFixed(3)),
        reason: unknown.length > 0 ? `literal absent from the prior: ${unknown.slice(0, 3).join(', ')}` : 'no close sentence in the prior',
      });
    }
  }
  const record = {
    skill: skillName,
    recorded_at: new Date().toISOString(),
    model: arg('--model', 'unknown'),
    threshold,
    skill_hash: `sha256:${sha(skillText)}`,
    prior_hash: `sha256:${sha(priorText)}`,
    body_lines: bodyLines(skillText).length,
    lines,
    released,
  };
  writeRecord(record);
  process.stdout.write(`${JSON.stringify({ skill: skillName, record: recordFile, body_lines: record.body_lines, protected: lines.length }, null, 2)}\n`);
  process.exit(0);
}

const record = loadRecord();
if (!record) {
  process.stdout.write(`${JSON.stringify({ skill: skillName, recorded: false, detail: `no record at ${recordFile} — run --record first` }, null, 2)}\n`);
  process.exit(0);
}

if (mode === '--release') {
  const hash = arg('--line');
  const evidence = arg('--evidence');
  const target = record.lines.find(l => l.hash === hash);
  if (!hash || !evidence || evidence.trim().length < 8) {
    process.stderr.write('ARGUMENT ERROR: --release needs --line <hash> and --evidence <the run or transcript that shows the line stale or harmful>.\n');
    process.exit(2);
  }
  if (!target) {
    process.stderr.write(`RELEASE ERROR: no protected line with hash ${hash}.\n`);
    process.exit(1);
  }
  record.lines = record.lines.filter(l => l.hash !== hash);
  record.released = [...(record.released ?? []), { hash, text: target.text, evidence: evidence.trim(), released_at: new Date().toISOString() }];
  writeRecord(record);
  process.stdout.write(`${JSON.stringify({ skill: skillName, released: hash, protected: record.lines.length }, null, 2)}\n`);
  process.exit(0);
}

const current = bodyLines(skillText);
const currentHashes = new Set(current.map(l => l.hash));
const referencesDir = path.join(skillDir, 'references');
if (fs.existsSync(referencesDir)) {
  for (const name of fs.readdirSync(referencesDir)) {
    if (!name.endsWith('.md')) continue;
    for (const line of bodyLines(read(path.join(referencesDir, name), 'REFERENCE'))) currentHashes.add(line.hash);
  }
}
const currentSets = current.map(l => ({ line: l, set: tokens(l.text) }));
const findings = [];
for (const line of record.lines) {
  if (currentHashes.has(line.hash)) continue;
  const set = tokens(line.text);
  let best = null;
  for (const c of currentSets) {
    const score = similarity(set, c.set);
    if (score >= 0.6 && (!best || score > best.score)) best = { score, line: c.line };
  }
  const lost = literals(line.text).filter(l => !skillText.toLowerCase().includes(l));
  findings.push({
    check: best ? 'protected_line_changed' : 'protected_line_removed',
    hash: line.hash,
    was: line.text,
    ...(best ? { now: best.line.text, now_line: best.line.line_no } : {}),
    ...(lost.length ? { literals_lost: lost } : {}),
  });
}
process.stdout.write(`${JSON.stringify({
  skill: skillName,
  recorded: true,
  recorded_at: record.recorded_at,
  model: record.model,
  stale_record: record.skill_hash !== `sha256:${sha(skillText)}`,
  protected: record.lines.length,
  findings,
}, null, 2)}\n`);
process.exit(has('--strict') && findings.length > 0 ? 10 : 0);
