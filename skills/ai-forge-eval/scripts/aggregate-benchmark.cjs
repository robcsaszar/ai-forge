#!/usr/bin/env node
/**
 * Aggregates benchmark trial results into a benchmark.json payload.
 * Usage:
 *   node scripts/aggregate-benchmark.cjs --trials <trials.json> --artifact <path>
 *     [--prior <benchmark.json>] [--min-pass-rate 0.8] [--max-flaky-std 0.2]
 *     [--max-regression 0.1] [--stage screen|confirm] [--state <dir>]
 *     [--retire-utility 0.35] [--mode library] [--candidate <id>] [--seed 1]
 *
 * Reads a trial-results JSON (schema in references/benchmarking.md), computes per-eval
 * mean/std-dev per arm, flaky flags, whether the artifact was read at all (bypass),
 * deltas vs a prior run (guarded by artifact hash), and a gate verdict. Prints the new
 * benchmark.json payload to stdout.
 *
 * --stage screen   needs 2 trials per arm; gates on net gain and no degraded eval only.
 * --stage confirm  needs 3 trials per arm; adds the net-gain rule to the full gate.
 * --state <dir>    reads the prior run from <dir>/benchmarks/<artifact>.json when --prior
 *                  is absent, then writes the payload there and appends the run to
 *                  <dir>/history/<artifact>.json with the lifecycle roll-up.
 *
 * --mode library  every eval needs trials with arm 'library' (the whole installed roster,
 *                  no instruction to use the artifact); gates on trigger misses and on
 *                  interference, and reports memory-on against memory-off.
 * --candidate <id> needs --state. Compares with the active benchmark in
 *                  <dir>/benchmarks/, lists assertions the candidate fixed and broke, and
 *                  writes only <dir>/candidates/<artifact>/<id>.json.
 *
 * Exits 0 on success (payload to stdout), 1 on failure (errors to stderr), 2 on an
 * invalid --stage. Zero dependencies.
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('path');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const crypto = require('crypto');

const argv = process.argv.slice(2);
function arg(flag, fallback = null) {
  const i = argv.indexOf(flag);
  return i !== -1 ? argv[i + 1] : fallback;
}
function numArg(flag, fallback) {
  const v = arg(flag);
  return v === null ? fallback : Number(v);
}

const trialsPath = arg('--trials');
const artifactPath = arg('--artifact');
const stateDir = arg('--state');
const STAGE = arg('--stage');
const RETIRE_UTILITY = numArg('--retire-utility', 0.35);
const MODE = arg('--mode');
const SEED = numArg('--seed', 1);
const candidateId = arg('--candidate');
if (MODE !== null && MODE !== 'library') {
  process.stderr.write(`ARGUMENT ERROR: --mode must be 'library' — got '${MODE}'.\n`);
  process.exit(2);
}
if (candidateId !== null && (!stateDir || !/^[A-Za-z0-9._-]+$/.test(candidateId))) {
  process.stderr.write('ARGUMENT ERROR: --candidate needs --state and an id of letters, digits, dot, dash or underscore.\n');
  process.exit(2);
}
if (STAGE !== null && STAGE !== 'screen' && STAGE !== 'confirm') {
  process.stderr.write(`ARGUMENT ERROR: --stage must be 'screen' or 'confirm' — got '${STAGE}'.\n`);
  process.exit(2);
}
const STAGE_TRIALS = { screen: 2, confirm: 3 }[STAGE] ?? 0;
const MIN_PASS_RATE = numArg('--min-pass-rate', 0.8);
const MAX_FLAKY_STD = numArg('--max-flaky-std', 0.2);
const MAX_REGRESSION = numArg('--max-regression', 0.1);

if (!trialsPath || !artifactPath) {
  process.stderr.write(
    'Usage: node aggregate-benchmark.cjs --trials <trials.json> --artifact <path> [--prior <benchmark.json>]\n',
  );
  process.exit(1);
}

// ── Read inputs ───────────────────────────────────────────────────────────────

function readJson(path, label) {
  let raw;
  try {
    raw = fs.readFileSync(path, 'utf8');
  } catch (e) {
    process.stderr.write(`${label} ERROR: cannot read ${path} — ${e.message}\n`);
    process.exit(1);
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    process.stderr.write(`${label} ERROR: invalid JSON in ${path} — ${e.message}\n`);
    process.exit(1);
    return undefined;
  }
}

const trials = readJson(trialsPath, 'TRIALS');

let artifactContent;
try {
  artifactContent = fs.readFileSync(artifactPath, 'utf8');
} catch (e) {
  process.stderr.write(`ARTIFACT ERROR: cannot read ${artifactPath} — ${e.message}\n`);
  process.exit(1);
}
const artifactHash = `sha256:${crypto.createHash('sha256').update(artifactContent).digest('hex')}`;

const artifactSlug = String(trials.artifact ?? 'artifact').replace(/[^A-Za-z0-9._-]/g, '-');
const activePath = stateDir ? path.join(stateDir, 'benchmarks', `${artifactSlug}.json`) : null;
const priorPath = arg('--prior') ?? (stateDir ? path.join(stateDir, 'benchmarks', `${artifactSlug}.json`) : null);
const historyPath = stateDir ? path.join(stateDir, 'history', `${artifactSlug}.json`) : null;

let prior = null;
if (priorPath && fs.existsSync(priorPath)) {
  prior = readJson(priorPath, 'PRIOR');
}
const artifactChanged = prior !== null && prior.artifact_hash !== artifactHash;

// ── Stats helpers ─────────────────────────────────────────────────────────────

function stats(nums) {
  const vals = nums.filter(n => n !== null && n !== undefined);
  if (vals.length === 0) return { mean: null, std: 0 };
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  if (vals.length < 2) return { mean, std: 0 };
  const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1);
  return { mean, std: Math.sqrt(variance) };
}
const round = (n, p = 3) => (n === null ? null : Number(n.toFixed(p)));

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function bootstrapInterval(deltas) {
  const vals = deltas.filter(n => n !== null && n !== undefined);
  if (vals.length < 2) return null;
  const random = seededRandom(SEED);
  const means = [];
  for (let i = 0; i < 2000; i += 1) {
    let sum = 0;
    for (let j = 0; j < vals.length; j += 1) sum += vals[Math.floor(random() * vals.length)];
    means.push(sum / vals.length);
  }
  means.sort((x, y) => x - y);
  return { low: round(means[49]), high: round(means[1949]), level: 0.95, resamples: 2000, tasks: vals.length };
}

function readRate(armTrials) {
  const known = armTrials.filter(t => typeof t.skill_read === 'boolean');
  if (known.length === 0) return null;
  return round(known.filter(t => t.skill_read).length / known.length);
}

function armStats(armTrials) {
  const pr = stats(armTrials.map(t => t.pass_rate));
  const tok = stats(armTrials.map(t => t.tokens));
  const dur = stats(armTrials.map(t => t.duration_ms));
  return {
    pass_rate_mean: round(pr.mean),
    pass_rate_std: round(pr.std),
    tokens_mean: round(tok.mean, 0),
    duration_ms_mean: round(dur.mean, 0),
    read_rate: readRate(armTrials),
  };
}

// ── Assertion discrimination ──────────────────────────────────────────────────
// Optional: when trials carry per-assertion results (`expectations: [{text, passed}]`),
// classify each assertion by how it behaves across both arms. Pass rate alone cannot
// distinguish an assertion that measures the artifact from one that measures the model.

function classifyAssertions(evalTrials) {
  const byText = new Map();

  for (const t of evalTrials) {
    // eslint-disable-next-line no-continue
    if (!Array.isArray(t.expectations)) continue;
    for (const e of t.expectations) {
      // eslint-disable-next-line no-continue
      if (!e || typeof e.text !== 'string') continue;
      if (!byText.has(e.text)) byText.set(e.text, { with_artifact: [], baseline: [] });
      const bucket = byText.get(e.text)[t.arm];
      if (bucket) bucket.push(e.passed === true);
    }
  }

  const out = [];
  for (const [text, arms] of byText) {
    // eslint-disable-next-line no-continue
    if (arms.with_artifact.length === 0 || arms.baseline.length === 0) continue;

    const rate = a => a.filter(Boolean).length / a.length;
    const w = rate(arms.with_artifact);
    const b = rate(arms.baseline);
    const mixed = a => a.some(Boolean) && !a.every(Boolean);

    let verdict;
    if (mixed(arms.with_artifact) || mixed(arms.baseline)) {
      verdict = 'flaky';
    } else if (w === 1 && b === 1) {
      verdict = 'non_discriminating';
    } else if (w === 0 && b === 0) {
      verdict = 'broken_or_unreachable';
    } else if (w === 1 && b === 0) {
      verdict = 'discriminating';
    } else if (w === 0 && b === 1) {
      verdict = 'artifact_hurting';
    } else {
      verdict = 'flaky';
    }

    out.push({
      text,
      with_pass_rate: round(w),
      baseline_pass_rate: round(b),
      verdict,
    });
  }
  return out;
}

const VERDICT_NOTE = {
  non_discriminating: 'passes in both arms — measures the model, not the artifact',
  broken_or_unreachable: 'fails in both arms — broken assertion or beyond model capability',
  artifact_hurting: 'passes without the artifact but fails with it',
  flaky: 'inconsistent across trials — tighten the wording',
};

// ── Per-eval aggregation ──────────────────────────────────────────────────────

if (!Array.isArray(trials.evals) || trials.evals.length === 0) {
  process.stderr.write('TRIALS ERROR: no evals in trial-results JSON\n');
  process.exit(1);
}

const priorEvals = new Map(
  (prior && prior.evals ? prior.evals : []).map(e => [e.eval_id, e]),
);

const failures = [];
const regressions = [];
const routingWarnings = [];

const priorHistory = historyPath && fs.existsSync(historyPath) ? readJson(historyPath, 'HISTORY') : null;
const historicalRate = priorHistory && priorHistory.lifecycle ? priorHistory.lifecycle.success_rate ?? null : null;
const active = candidateId && activePath && fs.existsSync(activePath) ? readJson(activePath, 'ACTIVE') : null;
const activeEvals = new Map((active && active.evals ? active.evals : []).map(e => [e.eval_id, e]));

function libraryStats(libraryArm, withStats) {
  const base = armStats(libraryArm);
  const misrouted = {};
  for (const t of libraryArm) {
    if (t.skill_read === false && typeof t.opened_first === 'string' && t.opened_first) {
      misrouted[t.opened_first] = (misrouted[t.opened_first] ?? 0) + 1;
    }
  }
  const memory = state => stats(libraryArm.filter(t => t.memory === state).map(t => t.pass_rate)).mean;
  const on = memory('on');
  const off = memory('off');
  return {
    ...base,
    misrouted,
    memory_on_pass_rate_mean: round(on),
    memory_off_pass_rate_mean: round(off),
    interference: base.pass_rate_mean !== null && withStats.pass_rate_mean !== null
      ? round(withStats.pass_rate_mean - base.pass_rate_mean)
      : null,
  };
}

function againstActive(evalId, assertions) {
  const activeEval = activeEvals.get(evalId);
  if (!activeEval || !Array.isArray(activeEval.assertions)) return null;
  const before = new Map(activeEval.assertions.map(a => [a.text, a.with_pass_rate]));
  const fixed = [];
  const broken = [];
  for (const a of assertions) {
    const was = before.get(a.text);
    if (was === undefined) continue;
    if (was < 1 && a.with_pass_rate === 1) fixed.push(a.text);
    if (was === 1 && a.with_pass_rate < 1) broken.push(a.text);
  }
  return { fixed, broken };
}

const evals = trials.evals.map((ev) => {
  const withArm = ev.trials.filter(t => t.arm === 'with_artifact');
  const baseArm = ev.trials.filter(t => t.arm === 'baseline');
  const naturalArm = ev.trials.filter(t => t.arm === 'natural');
  const libraryArm = ev.trials.filter(t => t.arm === 'library');
  const withStats = armStats(withArm);
  const baseStats = armStats(baseArm);
  const deltaMean = withStats.pass_rate_mean !== null && baseStats.pass_rate_mean !== null
    ? round(withStats.pass_rate_mean - baseStats.pass_rate_mean)
    : null;
  const flaky = withStats.pass_rate_std > MAX_FLAKY_STD;

  if (STAGE && (withArm.length < STAGE_TRIALS || baseArm.length < STAGE_TRIALS)) {
    failures.push(
      `eval ${ev.eval_id}: stage '${STAGE}' needs ${STAGE_TRIALS} trials per arm — got ${withArm.length} with, ${baseArm.length} baseline`,
    );
  }

  // Absolute-threshold gates (skipped at the screen stage: two trials cannot carry them)
  if (STAGE !== 'screen' && withStats.pass_rate_mean !== null && withStats.pass_rate_mean < MIN_PASS_RATE) {
    failures.push(
      `eval ${ev.eval_id}: pass_rate ${withStats.pass_rate_mean} < min ${MIN_PASS_RATE}`,
    );
  }
  if (flaky && STAGE !== 'screen') {
    failures.push(
      `eval ${ev.eval_id}: flaky (std ${withStats.pass_rate_std} > ${MAX_FLAKY_STD})`,
    );
  }

  // Regression vs prior — only meaningful for the same artifact
  const priorEval = priorEvals.get(ev.eval_id);
  if (priorEval && priorEval.with_artifact && withStats.pass_rate_mean !== null) {
    const drop = round(priorEval.with_artifact.pass_rate_mean - withStats.pass_rate_mean);
    if (drop > MAX_REGRESSION) {
      regressions.push(`eval ${ev.eval_id}: pass_rate down ${drop} vs prior`);
      if (!artifactChanged) {
        failures.push(`eval ${ev.eval_id}: regressed ${drop} > ${MAX_REGRESSION} vs prior`);
      }
    }
  }

  // Per-assertion discrimination (only when trials carry expectations)
  const assertions = classifyAssertions(ev.trials);
  for (const a of assertions) {
    if (a.verdict === 'artifact_hurting') {
      failures.push(
        `eval ${ev.eval_id}: assertion "${a.text}" passes without the artifact but fails with it`,
      );
    }
  }

  // Mechanism: did the artifact enter the run's context, and what did it do there.
  // A pass the artifact never took part in says nothing about the artifact.
  const hurting = assertions.some(a => a.verdict === 'artifact_hurting');
  let mechanism;
  if (withStats.read_rate === null) mechanism = 'unmeasured';
  else if (withStats.read_rate === 0) mechanism = 'none';
  else if (hurting || (deltaMean !== null && deltaMean < 0)) mechanism = 'counterproductive';
  else if (deltaMean !== null && deltaMean > 0) mechanism = 'effective';
  else mechanism = 'neutral';

  if (mechanism === 'none') {
    failures.push(
      `eval ${ev.eval_id}: skill bypass — no with-artifact run read the artifact, so its pass rate is unmeasured`,
    );
  }

  const naturalRead = readRate(naturalArm);
  if (naturalRead !== null && naturalRead < 0.5) {
    routingWarnings.push(
      `eval ${ev.eval_id}: opened in ${Math.round(naturalRead * 100)}% of natural runs — the artifact works when forced but is rarely loaded on its own`,
    );
  }

  let library = null;
  if (libraryArm.length) {
    library = libraryStats(libraryArm, withStats);
    const rivals = Object.keys(library.misrouted);
    if (library.read_rate !== null && library.read_rate < 0.5) {
      const line = `eval ${ev.eval_id}: opened in ${Math.round(library.read_rate * 100)}% of full-library runs${rivals.length ? ` — opened first instead: ${rivals.join(', ')}` : ''}`;
      routingWarnings.push(line);
      if (MODE === 'library') failures.push(`${line} (trigger miss)`);
    }
    if (MODE === 'library' && library.interference !== null && library.interference > MAX_REGRESSION) {
      failures.push(`eval ${ev.eval_id}: pass_rate drops ${library.interference} with the whole roster installed (interference)`);
    }
    if (library.memory_on_pass_rate_mean !== null && library.memory_off_pass_rate_mean !== null
      && library.memory_off_pass_rate_mean - library.memory_on_pass_rate_mean > MAX_REGRESSION) {
      routingWarnings.push(`eval ${ev.eval_id}: pass_rate is ${round(library.memory_off_pass_rate_mean - library.memory_on_pass_rate_mean)} lower with prior-work context in the session (memory on)`);
    }
  } else if (MODE === 'library') {
    failures.push(`eval ${ev.eval_id}: mode 'library' needs trials with arm 'library' — got none`);
  }

  const versus = candidateId ? againstActive(ev.eval_id, assertions) : null;
  const priority = historicalRate !== null && withStats.pass_rate_mean !== null
    ? round(Math.abs(withStats.pass_rate_mean - historicalRate))
    : null;

  return {
    eval_id: ev.eval_id,
    ...(typeof ev.category === 'string' ? { category: ev.category } : {}),
    with_artifact: withStats,
    baseline: baseStats,
    ...(naturalArm.length ? { natural: armStats(naturalArm) } : {}),
    ...(library ? { library } : {}),
    delta_mean: deltaMean,
    flaky,
    mechanism,
    priority,
    ...(assertions.length ? { assertions } : {}),
    ...(versus ? { fixed: versus.fixed, broken: versus.broken } : {}),
  };
});

// Roster-level roll-up of assertions that are not earning their place.
const assertionWarnings = [];
for (const ev of evals) {
  for (const a of ev.assertions ?? []) {
    if (a.verdict !== 'discriminating' && VERDICT_NOTE[a.verdict]) {
      assertionWarnings.push(`eval ${ev.eval_id}: "${a.text}" — ${VERDICT_NOTE[a.verdict]}`);
    }
  }
}

// ── Summary + payload ─────────────────────────────────────────────────────────

const withMeans = evals.map(e => e.with_artifact.pass_rate_mean).filter(n => n !== null);
const baseMeans = evals.map(e => e.baseline.pass_rate_mean).filter(n => n !== null);
const avg = a => (a.length ? round(a.reduce((x, y) => x + y, 0) / a.length) : null);
const withAvg = avg(withMeans);
const baseAvg = avg(baseMeans);

const summaryDelta = withAvg !== null && baseAvg !== null ? round(withAvg - baseAvg) : null;
const readRates = evals.map(e => e.with_artifact.read_rate).filter(n => n !== null);
const summaryRead = avg(readRates);

let summaryMechanism;
if (summaryRead === null) summaryMechanism = 'unmeasured';
else if (summaryRead === 0) summaryMechanism = 'none';
else if (summaryDelta !== null && summaryDelta < 0) summaryMechanism = 'counterproductive';
else if (summaryDelta !== null && summaryDelta > 0) summaryMechanism = 'effective';
else summaryMechanism = 'neutral';

let stage = null;
if (STAGE) {
  if (summaryDelta === null || summaryDelta <= 0) {
    failures.push(`stage '${STAGE}': no net gain (delta ${summaryDelta}) — keep a change only when it helps`);
  }
  for (const e of evals) {
    if (e.delta_mean !== null && e.delta_mean < -MAX_REGRESSION) {
      failures.push(`stage '${STAGE}': eval ${e.eval_id} is degraded by the artifact (delta ${e.delta_mean})`);
    }
  }
  const ok = failures.length === 0;
  const verdicts = { screen: ['proceed', 'stop'], confirm: ['retain', 'reject'] }[STAGE];
  stage = { name: STAGE, trials_per_arm: STAGE_TRIALS, verdict: ok ? verdicts[0] : verdicts[1] };
}

// ── Lifecycle (only with --state) ─────────────────────────────────────────────
// Utility is 0.5 at no lift, 1 at +0.5 lift, 0 at −0.5. A run the artifact was not read
// in has no utility: it is unmeasured and never counts toward retirement.

const timestamp = new Date().toISOString();
let lifecycle = null;
let history = null;
if (historyPath && !candidateId) {
  history = priorHistory ?? { artifact: trials.artifact, runs: [] };
  const measured = summaryMechanism !== 'unmeasured' && summaryMechanism !== 'none' && summaryDelta !== null;
  history.runs.push({
    timestamp,
    artifact_hash: artifactHash,
    stage: STAGE,
    with_pass_rate_mean: withAvg,
    baseline_pass_rate_mean: baseAvg,
    delta_mean: summaryDelta,
    read_rate: summaryRead,
    mechanism: summaryMechanism,
    utility: measured ? round(Math.min(1, Math.max(0, 0.5 + summaryDelta))) : null,
    gate_passed: failures.length === 0,
  });
  const used = history.runs.filter(r => r.utility !== null);
  const usage = used.length;
  const successRate = avg(used.map(r => r.with_pass_rate_mean).filter(n => n !== null));
  const utility = avg(used.map(r => r.utility));
  const harmful = history.runs.filter(r => r.mechanism === 'counterproductive').length;
  let tier = 'budding';
  if (usage >= 10 && successRate >= 0.85) tier = 'proficient';
  else if (usage >= 4 && successRate >= 0.7) tier = 'mature';
  else if (usage >= 1) tier = 'growing';
  const reasons = [];
  if (usage >= 2 && utility < RETIRE_UTILITY) reasons.push(`utility ${utility} < ${RETIRE_UTILITY} over ${usage} measured runs`);
  if (harmful >= 2) reasons.push(`${harmful} runs where the artifact made the result worse`);
  lifecycle = {
    runs: history.runs.length,
    measured_runs: usage,
    success_rate: successRate,
    utility,
    harmful_runs: harmful,
    tier,
    retire_recommended: reasons.length > 0,
    reasons,
  };
  history.lifecycle = lifecycle;
}

const categories = {};
for (const e of evals) {
  if (!e.category) continue;
  categories[e.category] ??= { evals: [], with: [], delta: [] };
  categories[e.category].evals.push(e.eval_id);
  if (e.with_artifact.pass_rate_mean !== null) categories[e.category].with.push(e.with_artifact.pass_rate_mean);
  if (e.delta_mean !== null) categories[e.category].delta.push(e.delta_mean);
}
const byCategory = Object.fromEntries(Object.entries(categories).map(([name, c]) => [
  name,
  { evals: c.evals, with_pass_rate_mean: avg(c.with), delta_mean: avg(c.delta) },
]));

const libraryEvals = evals.filter(e => e.library);
let candidate = null;
if (candidateId) {
  const fixedTotal = evals.reduce((n, e) => n + (e.fixed ? e.fixed.length : 0), 0);
  const brokenTotal = evals.reduce((n, e) => n + (e.broken ? e.broken.length : 0), 0);
  const passed = failures.length === 0;
  candidate = {
    id: candidateId,
    active_timestamp: active ? active.timestamp : null,
    compared: active !== null,
    fixed_total: fixedTotal,
    broken_total: brokenTotal,
    partial_repair: !passed && fixedTotal > 0,
    promote: passed && brokenTotal === 0 && STAGE === 'confirm',
  };
}

const payload = {
  artifact: trials.artifact,
  artifact_hash: artifactHash,
  timestamp,
  n_trials: trials.n_trials,
  thresholds: {
    min_pass_rate: MIN_PASS_RATE,
    max_flaky_std: MAX_FLAKY_STD,
    max_regression: MAX_REGRESSION,
  },
  evals,
  summary: {
    with_pass_rate_mean: withAvg,
    baseline_pass_rate_mean: baseAvg,
    delta_mean: summaryDelta,
    read_rate: summaryRead,
    mechanism: summaryMechanism,
    delta_interval: bootstrapInterval(evals.map(e => e.delta_mean)),
    priority_order: evals.filter(e => e.priority !== null).sort((x, y) => y.priority - x.priority).map(e => e.eval_id),
  },
  ...(Object.keys(byCategory).length ? { by_category: byCategory } : {}),
  ...(libraryEvals.length ? {
    library: {
      pass_rate_mean: avg(libraryEvals.map(e => e.library.pass_rate_mean).filter(n => n !== null)),
      read_rate: avg(libraryEvals.map(e => e.library.read_rate).filter(n => n !== null)),
      delta_interval: bootstrapInterval(libraryEvals.map(e => (
        e.library.pass_rate_mean !== null && e.baseline.pass_rate_mean !== null
          ? e.library.pass_rate_mean - e.baseline.pass_rate_mean
          : null
      ))),
    },
  } : {}),
  ...(candidate ? { candidate } : {}),
  ...(stage ? { stage } : {}),
  gate: { passed: failures.length === 0, failures },
  assertion_warnings: assertionWarnings,
  routing_warnings: routingWarnings,
  ...(lifecycle ? { lifecycle } : {}),
  comparison: {
    prior_timestamp: prior ? prior.timestamp : null,
    artifact_changed: artifactChanged,
    regressions,
  },
};

if (stateDir) {
  const writes = candidateId
    ? [[path.join(stateDir, 'candidates', artifactSlug, `${candidateId}.json`), payload]]
    : [[activePath, payload], [historyPath, history]];
  for (const [file, value] of writes) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  }
}

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
process.exit(0);
