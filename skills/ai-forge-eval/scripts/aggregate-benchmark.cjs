#!/usr/bin/env node
/**
 * Aggregates benchmark trial results into a benchmark.json payload.
 * Usage:
 *   node scripts/aggregate-benchmark.cjs --trials <trials.json> --artifact <path>
 *     [--prior <benchmark.json>] [--min-pass-rate 0.8] [--max-flaky-std 0.2]
 *     [--max-regression 0.1] [--stage screen|confirm] [--state <dir>]
 *     [--retire-utility 0.35]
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

const evals = trials.evals.map((ev) => {
  const withArm = ev.trials.filter(t => t.arm === 'with_artifact');
  const baseArm = ev.trials.filter(t => t.arm === 'baseline');
  const naturalArm = ev.trials.filter(t => t.arm === 'natural');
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

  return {
    eval_id: ev.eval_id,
    with_artifact: withStats,
    baseline: baseStats,
    ...(naturalArm.length ? { natural: armStats(naturalArm) } : {}),
    delta_mean: deltaMean,
    flaky,
    mechanism,
    ...(assertions.length ? { assertions } : {}),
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
if (historyPath) {
  history = fs.existsSync(historyPath) ? readJson(historyPath, 'HISTORY') : { artifact: trials.artifact, runs: [] };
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
  },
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
  const benchmarkPath = path.join(stateDir, 'benchmarks', `${artifactSlug}.json`);
  for (const [file, value] of [[benchmarkPath, payload], [historyPath, history]]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  }
}

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
process.exit(0);
