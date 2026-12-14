#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const stateFlag = args.indexOf('--state');
const state = stateFlag !== -1 && args[stateFlag + 1] ? args[stateFlag + 1] : '.ai-forge';

try {
  const event = JSON.parse(fs.readFileSync(0, 'utf8'));
  const input = event.tool_input ?? {};
  const fromPath = typeof input.file_path === 'string'
    ? input.file_path.split(path.sep).join('/').match(/(?:^|\/)((?:[^/]+\/)*skills\/([^/]+))\/SKILL\.md$/)
    : null;
  const skill = typeof input.skill === 'string' && input.skill ? input.skill : fromPath && fromPath[2];
  if (skill) {
    const base = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
    const file = path.join(base, state, 'usage', 'skill-opens.ndjson');
    const session = event.session_id ?? '';
    const seen = fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(`"session_id":"${session}"`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify({
      ts: new Date().toISOString(),
      session_id: session,
      skill,
      via: fromPath ? 'read' : 'skill_tool',
      location: fromPath ? fromPath[1] : null,
      first_in_session: !seen,
    })}\n`);
  }
} catch {
  process.exitCode = 0;
}
process.exit(0);
