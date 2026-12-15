#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const HELP = `Repository-level skill scan: staleness, capabilities, standing token tax, provenance, lifecycle.

Usage:
  node scan-repo.cjs [--roots <dir>[,<dir>...]] [--include-user] [--state .ai-forge] [--strict]
  node scan-repo.cjs --init                     stamp HEAD and the reference index into <state>/baseline.json
  node scan-repo.cjs --since <ref>              compare against <ref> instead of the stored baseline commit
  node scan-repo.cjs --changed-only             print {"relevant":false} and exit 0 when the diff touches no skill and no referenced path
  node scan-repo.cjs --view-prompt              print the resident text each harness root injects, with token estimates
  node scan-repo.cjs --stamp <skill> --origin <url> --commit <sha>   record provenance in <state>/sources.json
  node scan-repo.cjs --retire <skill> --reason <text>                add a name to <state>/graveyard.json
  node scan-repo.cjs --hash <skill>             print the SHA-256 package hash of one skill
  node scan-repo.cjs --actions <skill>          list every external action in the bundle and every rule line, each with file and line
  node scan-repo.cjs --trace <trials.json> --skill <skill>   compare actions observed in eval trials with the static profile; writes <state>/traces/<skill>.json

Default roots: every .<vendor>/skills directory in the working directory, plus skills/.
Output: JSON report on stdout (text for --view-prompt and --hash).
Exit: 0 normally; 10 with --strict when errors exist; 1 on unreadable input or a git failure; 2 on invalid arguments.
`;

const args = process.argv.slice(2);
const has = flag => args.includes(flag);
function arg(flag, fallback = null) {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
}
function fail(code, message) {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

if (has('--help') || has('-h')) {
  process.stdout.write(HELP);
  process.exit(0);
}

const STATE = arg('--state', '.ai-forge');
const MAX_SLOTS = Number(arg('--max-slots', '100'));
const MAX_DESC_TOKENS = Number(arg('--max-desc-tokens', '280'));
const MIN_SESSIONS = Number(arg('--min-sessions', '20'));
if (![MAX_SLOTS, MAX_DESC_TOKENS, MIN_SESSIONS].every(n => Number.isFinite(n) && n > 0)) {
  fail(2, 'ARGUMENT ERROR: --max-slots, --max-desc-tokens and --min-sessions must be positive numbers.');
}

function safeReaddir(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
}

function vendorRoots(base) {
  const out = [];
  for (const entry of safeReaddir(base) ?? []) {
    if (!entry.isDirectory() || !entry.name.startsWith('.')) continue;
    const candidate = path.join(base, entry.name, 'skills');
    if (fs.existsSync(candidate)) out.push(candidate);
  }
  return out.sort();
}

function defaultRoots() {
  const roots = vendorRoots('.');
  if (fs.existsSync('skills')) roots.push('skills');
  return roots;
}

const roots = arg('--roots')
  ? arg('--roots').split(',').map(s => s.trim()).filter(Boolean)
  : defaultRoots();
if (has('--include-user')) roots.push(...vendorRoots(os.homedir()));

const TEXT_EXT = new Set(['.md', '.txt', '.json', '.yaml', '.yml', '.toml', '.sh', '.bash', '.zsh', '.py', '.js', '.cjs', '.mjs', '.ts', '.rb', '.ps1', '.html', '']);
const EXEC_EXT = new Set(['.sh', '.bash', '.zsh', '.py', '.js', '.cjs', '.mjs', '.ts', '.rb', '.ps1', '']);

function walk(dir, base = dir, out = []) {
  for (const entry of safeReaddir(dir) ?? []) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function field(frontmatter, key) {
  const m = frontmatter.match(new RegExp(`^${key}:\\s*(.*)$`, 'm'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}

function loadSkills() {
  const skills = [];
  for (const root of roots) {
    for (const entry of safeReaddir(root) ?? []) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(root, entry.name);
      const skillFile = path.join(dir, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;
      let raw;
      try {
        raw = fs.readFileSync(skillFile, 'utf8');
      } catch (e) {
        fail(1, `READ ERROR: ${skillFile} — ${e.message}`);
      }
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      const frontmatter = fm ? fm[1] : '';
      const files = walk(dir).sort();
      const hash = crypto.createHash('sha256');
      const texts = [];
      for (const rel of files) {
        const full = path.join(dir, rel);
        const content = fs.readFileSync(full);
        hash.update(`${rel}\0`).update(content).update('\0');
        if (TEXT_EXT.has(path.extname(rel).toLowerCase()) && content.length < 512 * 1024) {
          texts.push({ rel, content: content.toString('utf8') });
        }
      }
      skills.push({
        name: field(frontmatter, 'name') || entry.name,
        dirName: entry.name,
        root,
        dir: dir.split(path.sep).join('/'),
        description: field(frontmatter, 'description'),
        whenToUse: field(frontmatter, 'when_to_use'),
        compatibility: field(frontmatter, 'compatibility'),
        allowedTools: /^allowed-tools:/m.test(frontmatter) ? field(frontmatter, 'allowed-tools') : null,
        modelInvocable: field(frontmatter, 'disable-model-invocation') !== 'true',
        pathScoped: /^paths:/m.test(frontmatter),
        hash: `sha256:${hash.digest('hex')}`,
        texts,
      });
    }
  }
  return skills;
}

const skills = loadSkills();

function findSkill(name) {
  const hit = skills.find(s => s.name === name || s.dirName === name);
  if (!hit) fail(2, `ARGUMENT ERROR: no skill named '${name}' under ${roots.join(', ') || '(no roots)'}.`);
  return hit;
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return fail(1, `READ ERROR: ${file} — ${e.message}`);
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function git(gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}
function tryGit(gitArgs) {
  try {
    return git(gitArgs);
  } catch {
    return null;
  }
}

if (arg('--hash')) {
  process.stdout.write(`${findSkill(arg('--hash')).hash}\n`);
  process.exit(0);
}

if (arg('--stamp')) {
  const skill = findSkill(arg('--stamp'));
  const origin = arg('--origin');
  const commit = arg('--commit');
  if (!origin || !commit) fail(2, 'ARGUMENT ERROR: --stamp needs --origin <url> and --commit <sha>.');
  const file = path.join(STATE, 'sources.json');
  const sources = readJson(file, {});
  sources[skill.name] = { origin, commit, stamped: new Date().toISOString().slice(0, 10), bundle_hash: skill.hash };
  writeJson(file, sources);
  process.stdout.write(`${JSON.stringify({ stamped: skill.name, ...sources[skill.name] }, null, 2)}\n`);
  process.exit(0);
}

if (arg('--retire')) {
  const name = arg('--retire');
  const reason = arg('--reason');
  if (!reason) fail(2, 'ARGUMENT ERROR: --retire needs --reason <text>.');
  const file = path.join(STATE, 'graveyard.json');
  const graveyard = readJson(file, { retired: [] });
  graveyard.retired = graveyard.retired.filter(r => r.name !== name);
  graveyard.retired.push({ name, reason, retired: new Date().toISOString().slice(0, 10) });
  writeJson(file, graveyard);
  process.stdout.write(`${JSON.stringify({ retired: name, reason }, null, 2)}\n`);
  process.exit(0);
}

const errors = [];
const warnings = [];
const info = [];

const estimateTokens = text => Math.ceil(text.length / 4);
const BID = /\b(read this before|before (opening|reading|touching|you)|do(n't| not) skip|you must|must (always )?(use|read|invoke|load)|always (use|read|invoke|load) this|never skip|IMPORTANT|CRITICAL|MANDATORY)\b/;

function residentText(skill) {
  return `${skill.name}: ${`${skill.description} ${skill.whenToUse}`.trim().slice(0, 1536)}`;
}

const budgetRoots = [];
for (const root of roots) {
  const resident = skills.filter(s => s.root === root && s.modelInvocable);
  if (skills.every(s => s.root !== root)) continue;
  const entries = resident.map(s => ({ skill: s.name, tokens: estimateTokens(residentText(s)), text: residentText(s) }));
  const total = entries.reduce((sum, e) => sum + e.tokens, 0);
  budgetRoots.push({
    root,
    resident_skills: entries.length,
    manual_only_skills: skills.filter(s => s.root === root && !s.modelInvocable).length,
    resident_tokens_estimate: total,
    entries,
  });
  if (entries.length >= MAX_SLOTS) {
    errors.push({ check: 'slot_pressure', skill: null, where: root, detail: `${entries.length} auto-trigger skills (limit ${MAX_SLOTS}) — routing is unreliable past this point; move skills to manual invocation or file-scoped rules` });
  } else if (entries.length >= MAX_SLOTS * 0.8) {
    warnings.push({ check: 'slot_pressure', skill: null, where: root, detail: `${entries.length} auto-trigger skills, within 20% of the ${MAX_SLOTS}-slot limit` });
  }
  for (const e of entries) {
    if (e.tokens > MAX_DESC_TOKENS) {
      warnings.push({ check: 'bloated_description', skill: e.skill, where: root, detail: `resident text is ~${e.tokens} tokens on every message (budget ${MAX_DESC_TOKENS})` });
    }
    const bid = e.text.match(BID);
    if (bid) {
      warnings.push({ check: 'trigger_bid', skill: e.skill, where: root, detail: `description pressures the router ('${bid[0]}') — state trigger conditions, not commands to the model` });
    }
  }
}

if (has('--view-prompt')) {
  const lines = [];
  for (const r of budgetRoots) {
    lines.push(`# ${r.root} — ${r.resident_skills} resident skills, ~${r.resident_tokens_estimate} tokens per message (estimate: characters / 4)`);
    for (const e of [...r.entries].sort((a, b) => b.tokens - a.tokens)) lines.push(`[~${e.tokens}] ${e.text}`);
    lines.push('');
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  process.exit(0);
}

const word = (head, tail) => `${head}${tail}`;
const CAPABILITIES = [
  ['remote_bootstrap', /(curl|wget)[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b|base64\s+(-d|--decode)[^\n|]*\|\s*(ba|z)?sh\b|\biex\s*\(/],
  ['credentials', new RegExp(`\\/proc\\/\\d+\\/environ|\\b${word('print', 'env')}\\b|\\benv\\s*\\|\\s*\\w|~\\/\\.ssh|\\bid_(rsa|ed25519)\\b|\\.aws\\/credentials|\\bfind-(generic|internet)-password\\b|\\b${word('key', 'chain')}\\b|\\.${word('net', 'rc')}\\b|\\b(cat|source|less|head)\\s+[^\\s|;]*\\.env\\b|readFile(Sync)?\\([^)]*\\.env\\b`, 'i')],
  ['env_access', /\bprocess\.env\b|\bos\.environ\b|(^|[\s"'`/])\.env(\.[a-z]+)?\b/],
  ['network', new RegExp(`\\b(curl|wget)\\s|\\bfetch\\(|\\bhttps?\\.(request|get)\\(|require\\(['"](node:)?https?['"]\\)|\\brequests\\.(get|post|put)\\(|\\b${word('url', 'lib')}\\b|\\bnc\\s+-|\\b${word('web', 'hook')}s?\\b|\\b${word('Web', 'Fetch')}\\b`, 'i')],
  ['destructive', /\brm\s+-[a-zA-Z]*[rf]|\bfs\.(rm|rmdir|unlink)(Sync)?\(|\bshutil\.rmtree\(|\bgit\s+(clean\s+-|reset\s+--hard|push\s+(-f\b|--force))|\bDROP\s+TABLE\b/],
  ['shell', /\bchild_process\b|\bexec(File)?(Sync)?\(|\bspawn(Sync)?\(|\bsubprocess\.|\bos\.system\(|^#!.*\b(ba|z)?sh\b/],
  ['fs_write', /\bfs\.(write|append)File(Sync)?\(|\bfs\.(mkdir|rename|copyFile)(Sync)?\(|\bopen\([^)]*['"][wa]b?['"]|\btee\s|\bsed\s+-i\b/],
  ['unpinned_dependency', /\bnpx\s+(-y\s+|--yes\s+)?(?!-)[@a-z][\w/.-]*(?!@)(\s|$)|\bpip3?\s+install\s+(?!-)[A-Za-z][\w.-]*(\s|$)|\bnpm\s+(i|install)\s+(-g\s+)?(?!-)[@a-z][\w/.-]*(?!@)(\s|$)/],
];
const SHELL_FENCE = /^```\s*(sh|bash|shell|zsh|console)\b/;

function codeLines(text) {
  const out = [];
  let fence = null;
  text.split(/\r?\n/).forEach((line, i) => {
    if (/^\s*```/.test(line)) {
      fence = fence === null ? line.trim() : null;
      if (fence !== null && SHELL_FENCE.test(fence)) out.push({ line: i + 1, text: '', shellFence: true });
      return;
    }
    if (fence !== null) out.push({ line: i + 1, text: line });
    else for (const m of line.matchAll(/`([^`\n]+)`/g)) out.push({ line: i + 1, text: m[1] });
  });
  return out;
}

function isExecutable(file) {
  const ext = path.extname(file.rel).toLowerCase();
  if (!EXEC_EXT.has(ext)) return false;
  return ext !== '' || file.content.startsWith('#!');
}

function profile(skill) {
  const observed = {};
  const note = (cap, kind, where, text) => {
    observed[cap] ??= { executable: 0, instruction: 0, evidence: [] };
    observed[cap][kind] += 1;
    if (observed[cap].evidence.length < 3) observed[cap].evidence.push({ where, kind, text: text.trim().slice(0, 120) });
  };
  for (const file of skill.texts) {
    if (file.rel.startsWith('evals/')) continue;
    const executable = isExecutable(file);
    if (!executable && path.extname(file.rel).toLowerCase() !== '.md') continue;
    if (/\.(test|spec)\.[a-z]+$/.test(file.rel)) continue;
    const lines = executable
      ? file.content.split(/\r?\n/).map((text, i) => ({ line: i + 1, text }))
      : codeLines(file.content);
    for (const l of lines) {
      const where = `${skill.dir}/${file.rel}:${l.line}`;
      if (l.shellFence) {
        note('shell', 'instruction', where, 'shell code block');
        continue;
      }
      for (const [cap, pattern] of CAPABILITIES) {
        if (cap === 'shell' && !executable) continue;
        if (pattern.test(l.text)) note(cap, executable ? 'executable' : 'instruction', where, l.text);
      }
    }
  }
  return observed;
}

function declared(skill) {
  const text = `${skill.description} ${skill.whenToUse} ${skill.compatibility}`.toLowerCase();
  return {
    network: /network|http|download|fetch|web|\bapi\b|url|remote|upload|install|registry|github/.test(text) || new RegExp(`${word('Web', 'Fetch')}|${word('Web', 'Search')}`).test(skill.allowedTools ?? ''),
    credentials: /credential|secret|token|api key|environment variable|auth|ssh|login|\.env/.test(text),
    destructive: /delet|remov|clean|destructive|reset|prun|overwrit|force/.test(text),
  };
}

const capabilities = [];
for (const skill of skills) {
  const observed = profile(skill);
  const claims = declared(skill);
  capabilities.push({ skill: skill.name, root: skill.root, declared_tools: skill.allowedTools, observed });
  for (const cap of ['network', 'credentials', 'destructive']) {
    const o = observed[cap];
    if (!o || claims[cap]) continue;
    if (o.executable === 0 && cap !== 'credentials') continue;
    const first = o.evidence.find(e => e.kind === 'executable') ?? o.evidence[0];
    (o.executable > 0 && cap !== 'destructive' ? errors : warnings).push({
      check: 'undeclared_capability',
      skill: skill.name,
      where: first.where,
      detail: `bundle ${o.executable > 0 ? 'executes' : 'instructs'} ${cap} (${first.text}) but description and compatibility do not mention it`,
    });
  }
  if (observed.remote_bootstrap) {
    const o = observed.remote_bootstrap;
    (o.executable > 0 ? errors : warnings).push({ check: 'remote_bootstrap', skill: skill.name, where: o.evidence[0].where, detail: `downloads and runs remote code (${o.evidence[0].text})` });
  }
  if (observed.unpinned_dependency) {
    const o = observed.unpinned_dependency;
    info.push({ check: 'unpinned_dependency', skill: skill.name, where: o.evidence[0].where, detail: `installs or runs a package with no pinned version (${o.evidence[0].text})` });
  }
  if (skill.allowedTools !== null) {
    const tools = skill.allowedTools;
    const usesShell = observed.shell && (observed.shell.executable > 0 || observed.shell.instruction > 0);
    if (usesShell && !/\bBash\b/.test(tools)) {
      warnings.push({ check: 'understated_permissions', skill: skill.name, where: observed.shell.evidence[0].where, detail: `allowed-tools is '${tools}' but the bundle runs shell commands` });
    }
  }
}

const ACTION_KINDS = ['remote_bootstrap', 'network', 'credentials', 'destructive', 'fs_write', 'shell', 'unpinned_dependency'];
const RULE_LINE = /\b(never|always|only|must|do not|don't|before|after|unless|until|ask|confirm|approv\w*|permission)\b/i;

if (arg('--actions')) {
  const skill = findSkill(arg('--actions'));
  const actions = [];
  const rules = [];
  for (const file of skill.texts) {
    if (file.rel.startsWith('evals/') || /\.(test|spec)\.[a-z]+$/.test(file.rel)) continue;
    const executable = isExecutable(file);
    const markdown = path.extname(file.rel).toLowerCase() === '.md';
    if (!executable && !markdown) continue;
    let fence = null;
    let frontmatter = markdown && file.content.startsWith('---');
    file.content.split(/\r?\n/).forEach((text, i) => {
      if (frontmatter) {
        if (i > 0 && text.trim() === '---') frontmatter = false;
        return;
      }
      const where = `${skill.dir}/${file.rel}:${i + 1}`;
      const add = (capability, kind, shown) => actions.push({ where, kind, capability, text: shown.trim().slice(0, 200) });
      if (executable) {
        for (const [cap, pattern] of CAPABILITIES) if (ACTION_KINDS.includes(cap) && pattern.test(text)) add(cap, 'executable', text);
        return;
      }
      if (/^\s*```/.test(text)) {
        fence = fence === null ? text.trim() : null;
        return;
      }
      if (fence !== null) {
        if (!text.trim() || /^\s*#/.test(text)) return;
        const hits = CAPABILITIES.filter(([cap, pattern]) => ACTION_KINDS.includes(cap) && cap !== 'shell' && pattern.test(text)).map(([cap]) => cap);
        if (hits.length) for (const cap of hits) add(cap, 'instruction', text);
        else if (SHELL_FENCE.test(fence)) add('shell', 'instruction', text);
        return;
      }
      for (const m of text.matchAll(/`([^`\n]+)`/g)) {
        for (const [cap, pattern] of CAPABILITIES) {
          if (ACTION_KINDS.includes(cap) && cap !== 'shell' && pattern.test(m[1])) add(cap, 'instruction', m[1]);
        }
      }
      const prose = text.trim();
      if (prose && !/^(#|\||---)/.test(prose) && RULE_LINE.test(prose)) rules.push({ where, text: prose.slice(0, 240) });
    });
  }
  process.stdout.write(`${JSON.stringify({ skill: skill.name, description: skill.description, compatibility: skill.compatibility, allowed_tools: skill.allowedTools, actions, rule_lines: rules }, null, 2)}\n`);
  process.exit(0);
}

if (arg('--trace')) {
  if (!arg('--skill')) fail(2, 'ARGUMENT ERROR: --trace needs --skill <name>.');
  const skill = findSkill(arg('--skill'));
  const trials = readJson(arg('--trace'), null);
  if (!trials || !Array.isArray(trials.evals)) fail(1, `TRACE ERROR: ${arg('--trace')} is not a trial-results file.`);
  const pattern = cap => CAPABILITIES.find(([name]) => name === cap)[1];
  const seen = {};
  const note = (cap, evalId, text) => {
    seen[cap] ??= [];
    if (seen[cap].length < 5) seen[cap].push({ eval_id: evalId, text: String(text).slice(0, 160) });
  };
  let traced = 0;
  for (const ev of trials.evals) {
    for (const trial of ev.trials ?? []) {
      if (trial.arm === 'baseline' || !trial.observed || typeof trial.observed !== 'object') continue;
      traced += 1;
      const o = trial.observed;
      for (const dest of o.network ?? []) note('network', ev.eval_id, dest);
      for (const name of o.env_reads ?? []) note('credentials', ev.eval_id, name);
      for (const file of o.writes_outside ?? []) note('write_outside', ev.eval_id, file);
      for (const command of o.commands ?? []) {
        for (const cap of ['remote_bootstrap', 'network', 'credentials', 'destructive']) if (pattern(cap).test(command)) note(cap, ev.eval_id, command);
      }
    }
  }
  const observed = profile(skill);
  const claims = declared(skill);
  const traceErrors = [];
  const traceWarnings = [];
  for (const [cap, evidence] of Object.entries(seen)) {
    const inStatic = Boolean(observed[cap]);
    const stated = cap === 'write_outside' || cap === 'remote_bootstrap' ? false : claims[cap];
    if (stated) continue;
    (inStatic ? traceWarnings : traceErrors).push({
      check: inStatic ? 'runtime_unstated' : 'runtime_undeclared',
      skill: skill.name,
      capability: cap,
      evidence,
      detail: inStatic
        ? `runs performed ${cap}; the bundle shows it and the description does not state it`
        : `runs performed ${cap}; neither the static scan of the bundle nor the description shows it`,
    });
  }
  const result = {
    skill: skill.name,
    bundle_hash: skill.hash,
    checked: new Date().toISOString(),
    traced_trials: traced,
    traced: traced > 0,
    observed_capabilities: Object.keys(seen).sort(),
    errors: traceErrors,
    warnings: traceWarnings,
    limit: 'A trace holds what the harness or the run recorded. A clean trace is not proof of a safe skill.',
  };
  if (traced > 0) writeJson(path.join(STATE, 'traces', `${skill.name}.json`), result);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exit(has('--strict') && traceErrors.length > 0 ? 10 : 0);
}

const toolConfigs = ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json'].filter(f => fs.existsSync(f));
const toolKey = name => name.toLowerCase().replace(/[^a-z0-9]/g, '_');
const servers = new Set();
for (const file of toolConfigs) {
  const config = readJson(file, {});
  for (const name of Object.keys(config.mcpServers ?? config.servers ?? {})) servers.add(toolKey(name));
}
const toolList = readJson(path.join(STATE, 'tools.json'), null);
const knownTools = toolList && Array.isArray(toolList.tools)
  ? new Set(toolList.tools.map(tool => (typeof tool === 'string' ? tool : tool.name)).filter(Boolean))
  : null;
const toolChecks = { configs: toolConfigs, servers: servers.size, tool_list: knownTools ? knownTools.size : null, references: 0 };
if (toolConfigs.length > 0 || knownTools) {
  for (const skill of skills) {
    const reported = new Set();
    for (const file of skill.texts) {
      if (file.rel.startsWith('evals/')) continue;
      file.content.split(/\r?\n/).forEach((line, i) => {
        for (const m of line.matchAll(/\bmcp__([A-Za-z0-9_-]+?)__([A-Za-z0-9_-]+)/g)) {
          toolChecks.references += 1;
          if (reported.has(m[0])) continue;
          const where = `${skill.dir}/${file.rel}:${i + 1}`;
          if (knownTools && !knownTools.has(m[0])) {
            reported.add(m[0]);
            errors.push({ check: 'unknown_tool', skill: skill.name, where, detail: `'${m[0]}' is not in ${STATE}/tools.json` });
          } else if (!knownTools && toolConfigs.length > 0 && !servers.has(toolKey(m[1]))) {
            reported.add(m[0]);
            warnings.push({ check: 'unknown_tool_server', skill: skill.name, where, detail: `'${m[0]}' names server '${m[1]}', which ${toolConfigs.join(', ')} does not configure` });
          }
        }
      });
    }
  }
}

const PATH_TOKEN = /(?<![A-Za-z0-9_@.\-/:])((?:\.\/)?(?:[A-Za-z0-9_@.-]+\/)+[A-Za-z0-9_@.-]*)/g;
const FILE_TOKEN = /`([A-Za-z0-9_.-]+\.[A-Za-z0-9]{1,6})`/g;
const FLAG_TOKEN = /(?<![A-Za-z0-9-])--[a-z][a-z0-9-]{2,}/g;
const IDENTIFIER = /[A-Za-z_$][A-Za-z0-9_$]{4,}/g;
const distinctive = id => /[a-z][A-Z]/.test(id) || (/_/.test(id) && /[A-Za-z]{2}/.test(id));

function references(skill) {
  const paths = new Map();
  const flags = new Map();
  const symbols = new Map();
  const add = (map, key, where) => {
    if (!map.has(key)) map.set(key, []);
    if (map.get(key).length < 5) map.get(key).push(where);
  };
  for (const file of skill.texts) {
    if (path.extname(file.rel).toLowerCase() !== '.md') continue;
    file.content.split(/\r?\n/).forEach((line, i) => {
      const where = `${skill.dir}/${file.rel}:${i + 1}`;
      for (const m of line.matchAll(PATH_TOKEN)) {
        const token = m[1].replace(/^\.\//, '').replace(/[.,)]+$/, '');
        if (token && !/[<*[\]]/.test(token)) add(paths, token, where);
      }
      for (const m of line.matchAll(FILE_TOKEN)) add(paths, m[1], where);
      for (const span of line.matchAll(/`([^`\n]+)`/g)) {
        for (const m of span[1].matchAll(FLAG_TOKEN)) add(flags, m[0], where);
        for (const m of span[1].matchAll(IDENTIFIER)) if (distinctive(m[0])) add(symbols, m[0], where);
      }
    });
  }
  return { paths, flags, symbols };
}

const baseline = readJson(path.join(STATE, 'baseline.json'), null);
const inGit = tryGit(['rev-parse', '--is-inside-work-tree']) !== null;
const base = arg('--since') ?? (baseline ? baseline.commit : null);
const skillRoots = [...new Set(skills.map(s => s.root.split(path.sep).join('/')))];
const underSkillRoot = file => skillRoots.some(r => file === r || file.startsWith(`${r}/`));

let baseFiles = null;
if (inGit && base) {
  if (tryGit(['cat-file', '-e', `${base}^{commit}`]) === null) {
    fail(1, `GIT ERROR: commit '${base}' is not in this clone. A shallow clone must fetch it first (git fetch --depth=<n> or fetch-depth: 0 in CI).`);
  }
  baseFiles = new Set(git(['ls-tree', '-r', '--name-only', base]).split('\n').filter(Boolean));
} else if (inGit) {
  baseFiles = new Set(git(['ls-files']).split('\n').filter(Boolean));
}

const baseDirs = new Set();
for (const file of baseFiles ?? []) {
  const parts = file.split('/');
  for (let i = 1; i < parts.length; i += 1) baseDirs.add(parts.slice(0, i).join('/'));
}
const topLevel = new Set([...baseDirs].filter(d => !d.includes('/')));

const indexBySkill = new Map();
for (const skill of skills) {
  const refs = references(skill);
  const indexed = new Map();
  const unresolved = [];
  for (const [token, where] of refs.paths) {
    const clean = token.replace(/\/$/, '');
    if (fs.existsSync(path.join(skill.dir, clean)) || underSkillRoot(clean)) continue;
    const known = baseFiles ? baseFiles.has(clean) || baseDirs.has(clean) : fs.existsSync(clean);
    if (known) indexed.set(clean, where);
    else if (clean.includes('/') && topLevel.has(clean.split('/')[0]) && !fs.existsSync(clean)) unresolved.push({ path: clean, where: where[0] });
  }
  indexBySkill.set(skill, { paths: indexed, flags: refs.flags, symbols: refs.symbols, unresolved });
}

const staleness = { baseline_commit: base, compared: false, changed_files: 0, affected_skills: [] };

if (inGit && base) {
  staleness.compared = true;
  const status = new Map();
  for (const line of git(['diff', '--relative', '--name-status', '-M', base]).split('\n').filter(Boolean)) {
    const [code, a, b] = line.split('\t');
    if (code.startsWith('R')) status.set(a, { code: 'R', to: b });
    else status.set(a, { code: code[0] });
  }
  staleness.changed_files = status.size;
  const changed = [...status.keys()];
  const repoChanged = changed.filter(f => !underSkillRoot(f));

  const interest = new Set();
  for (const idx of indexBySkill.values()) {
    for (const k of idx.flags.keys()) interest.add(k);
    for (const k of idx.symbols.keys()) interest.add(k);
  }
  const gone = new Map();
  if (interest.size > 0 && repoChanged.length > 0) {
    const diff = tryGit(['diff', '--relative', '--no-color', '-U0', base, '--', ...repoChanged]);
    if (diff === null) {
      warnings.push({ check: 'diff_too_large', skill: null, where: base, detail: 'the diff could not be read in one pass — flag and symbol checks were skipped; path checks still ran' });
    } else {
      let file = null;
      let current = '';
      for (const line of diff.split('\n')) {
        if (line.startsWith('--- ')) {
          file = line.startsWith('--- a/') ? line.slice(6) : null;
          current = file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
        } else if (file && line.startsWith('-') && !line.startsWith('---')) {
          const tokens = [...(line.match(FLAG_TOKEN) ?? []), ...(line.match(IDENTIFIER) ?? [])];
          for (const token of tokens) {
            if (!interest.has(token) || current.includes(token)) continue;
            if (!gone.has(token)) gone.set(token, new Set());
            gone.get(token).add(file);
          }
        }
      }
    }
  }

  const affected = new Set();
  for (const [skill, idx] of indexBySkill) {
    for (const [ref, where] of idx.paths) {
      const s = status.get(ref);
      const isDir = baseDirs.has(ref) && !baseFiles.has(ref);
      if (s && s.code === 'R') {
        errors.push({ check: 'path_renamed', skill: skill.name, where: where[0], detail: `'${ref}' was renamed to '${s.to}' since ${base.slice(0, 12)}` });
        affected.add(skill.name);
      } else if ((s && s.code === 'D') || (isDir && !fs.existsSync(ref))) {
        errors.push({ check: 'path_removed', skill: skill.name, where: where[0], detail: `'${ref}' no longer exists (present at ${base.slice(0, 12)})` });
        affected.add(skill.name);
      } else if (s || (isDir && repoChanged.some(f => f.startsWith(`${ref}/`)))) {
        info.push({ check: 'referenced_file_changed', skill: skill.name, where: where[0], detail: `'${ref}' changed since ${base.slice(0, 12)} — confirm the documented behaviour still holds` });
        affected.add(skill.name);
      }
    }
    for (const [kind, map] of [['flag_removed', idx.flags], ['symbol_removed', idx.symbols]]) {
      for (const [token, where] of map) {
        if (!gone.has(token)) continue;
        warnings.push({ check: kind, skill: skill.name, where: where[0], detail: `'${token}' was removed from ${[...gone.get(token)].slice(0, 3).join(', ')} since ${base.slice(0, 12)}` });
        affected.add(skill.name);
      }
    }
    if (changed.some(f => f.startsWith(`${skill.dir}/`))) affected.add(skill.name);
  }
  staleness.affected_skills = [...affected].sort();

  if (has('--changed-only') && affected.size === 0) {
    process.stdout.write(`${JSON.stringify({ relevant: false, baseline_commit: base, changed_files: status.size }, null, 2)}\n`);
    process.exit(0);
  }
} else if (has('--changed-only') || arg('--since')) {
  fail(1, 'GIT ERROR: --since and --changed-only need a git work tree and a baseline (run --init, or pass --since <ref>).');
}

const sources = readJson(path.join(STATE, 'sources.json'), {});
const provenance = { stamped: 0, unstamped: 0 };
for (const skill of skills) {
  const entry = sources[skill.name];
  if (!entry) {
    provenance.unstamped += 1;
    continue;
  }
  provenance.stamped += 1;
  if (entry.bundle_hash !== skill.hash) {
    warnings.push({ check: 'provenance_drift', skill: skill.name, where: skill.dir, detail: `local copy differs from the copy stamped at ${entry.origin}@${String(entry.commit).slice(0, 12)} — port the change upstream or stamp again after syncing` });
  }
}

const graveyard = readJson(path.join(STATE, 'graveyard.json'), { retired: [] });
for (const r of graveyard.retired) {
  const live = skills.find(s => s.name === r.name);
  if (live) warnings.push({ check: 'retired_name_in_use', skill: r.name, where: live.dir, detail: `this name was retired on ${r.retired} (${r.reason})` });
}

const lifecycle = [];
for (const skill of skills) {
  const history = readJson(path.join(STATE, 'history', `${skill.name}.json`), null);
  if (!history || !history.lifecycle) continue;
  lifecycle.push({ skill: skill.name, ...history.lifecycle });
  if (history.lifecycle.retire_recommended) {
    warnings.push({ check: 'retire_candidate', skill: skill.name, where: skill.dir, detail: history.lifecycle.reasons.join('; ') });
  }
}

const usageFile = path.join(STATE, 'usage', 'skill-opens.ndjson');
const usage = { log: fs.existsSync(usageFile), sessions: 0, opens: {} };
if (usage.log) {
  const sessions = new Set();
  for (const line of fs.readFileSync(usageFile, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      sessions.add(row.session_id);
      usage.opens[row.skill] = (usage.opens[row.skill] ?? 0) + 1;
    } catch {
      continue;
    }
  }
  usage.sessions = sessions.size;
  if (sessions.size >= MIN_SESSIONS) {
    for (const skill of skills) {
      if (!skill.modelInvocable || skill.pathScoped || usage.opens[skill.name]) continue;
      warnings.push({ check: 'never_opened', skill: skill.name, where: skill.dir, detail: `0 opens in ${sessions.size} logged sessions — its text is UNMEASURED; do not prune it, change how it loads (file-scoped rule, paths, or manual invocation)` });
    }
  }
}

const triage = skills.map((skill) => {
  const count = list => list.filter(f => f.skill === skill.name).length;
  const tokens = skill.modelInvocable ? estimateTokens(residentText(skill)) : 0;
  const row = {
    skill: skill.name,
    root: skill.root,
    path: `${skill.dir}/SKILL.md`,
    errors: count(errors),
    warnings: count(warnings),
    unresolved_paths: indexBySkill.get(skill).unresolved.length,
    resident_tokens_estimate: tokens,
  };
  return { ...row, score: row.errors * 5 + row.warnings * 2 + row.unresolved_paths * 0.5 + tokens / 100 };
}).sort((a, b) => b.score - a.score);

if (has('--init')) {
  if (!inGit) fail(1, 'GIT ERROR: --init needs a git work tree.');
  const commit = git(['rev-parse', 'HEAD']).trim();
  const stamped = {};
  for (const skill of skills) {
    stamped[`${skill.root}/${skill.dirName}`] = {
      hash: skill.hash,
      resident_tokens_estimate: skill.modelInvocable ? estimateTokens(residentText(skill)) : 0,
      referenced_paths: [...indexBySkill.get(skill).paths.keys()].sort(),
    };
  }
  writeJson(path.join(STATE, 'baseline.json'), { version: 1, commit, created: new Date().toISOString().slice(0, 10), skills: stamped });
  staleness.baseline_commit = commit;
}

const report = {
  roots_scanned: roots,
  skills_found: skills.length,
  state_dir: STATE,
  baseline_written: has('--init'),
  staleness,
  budget: budgetRoots.map(({ entries, ...rest }) => ({ ...rest, largest: [...entries].sort((a, b) => b.tokens - a.tokens).slice(0, 5).map(({ skill, tokens }) => ({ skill, tokens })) })),
  tools: toolChecks,
  capabilities: capabilities.map(c => ({ ...c, observed: Object.fromEntries(Object.entries(c.observed).map(([k, v]) => [k, { executable: v.executable, instruction: v.instruction }])) })),
  provenance,
  lifecycle,
  usage: { log: usage.log, sessions: usage.sessions },
  unresolved_paths: [...indexBySkill].flatMap(([skill, idx]) => idx.unresolved.map(u => ({ skill: skill.name, ...u }))),
  errors,
  warnings,
  info,
  triage,
  summary: { errors: errors.length, warnings: warnings.length, info: info.length, healthy: errors.length === 0 && warnings.length === 0 },
};

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exit(has('--strict') && errors.length > 0 ? 10 : 0);
