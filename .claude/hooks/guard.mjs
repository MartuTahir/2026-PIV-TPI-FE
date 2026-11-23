#!/usr/bin/env node
/**
 * PreToolUse guard for Claude Code (Bash, Edit, Write).
 *
 * Bypassing the quality gates is never silent: any attempt is escalated to a permission prompt so
 * the human decides explicitly, and every attempt is appended to .harness/bypass.log.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const tool = input.tool_name;
const toolInput = input.tool_input ?? {};

const BASH_BYPASS = [
  [/--no-verify\b/, 'skips git hooks (--no-verify)'],
  [/\bgit\s+(commit|push|merge|rebase|cherry-pick)\b[^\n|;&]*\s-n\b/, 'skips git hooks (-n)'],
  [/\bHUSKY\s*=\s*0\b/, 'disables Husky (HUSKY=0)'],
  [/\bHUSKY_SKIP_HOOKS\b/, 'disables Husky hooks'],
  [/\bSKIP_(CHECKS|VERIFY|HOOKS|TESTS)\b/i, 'skips verification via env var'],
  [/\bgit\s+config\b[^\n]*core\.hooksPath/, 'redirects git hooks'],
  [/\bgit\s+push\b[^\n]*(--force\b|-f\b|--force-with-lease)/, 'force push'],
  [/\bgit\s+reset\s+--hard\b/, 'destructive reset'],
  [/\bng\s+build\b/, 'local ng build is forbidden by AGENTS.md (use npm run verify)'],
  [
    /\b(ng|npm\s+run|npx)\s+(test|vitest)[^\n]*(--passWithNoTests|--bail=0)/,
    'weakens the test run',
  ],
];

const PROTECTED_PATHS = [
  /(^|[\\/])\.husky[\\/]/,
  /(^|[\\/])\.claude[\\/](settings(\.local)?\.json|hooks[\\/])/,
  /(^|[\\/])eslint\.config\.[cm]?js$/,
  /(^|[\\/])\.stylelintrc/,
  /(^|[\\/])\.github[\\/]workflows[\\/]/,
  /(^|[\\/])scripts[\\/]harness[\\/]/,
];

let reason = null;

if (tool === 'Bash') {
  const command = String(toolInput.command ?? '');
  const hit = BASH_BYPASS.find(([pattern]) => pattern.test(command));
  if (hit) reason = `Quality-gate bypass detected: ${hit[1]}.`;
} else if (tool === 'Edit' || tool === 'Write') {
  const file = String(toolInput.file_path ?? '');
  if (PROTECTED_PATHS.some(pattern => pattern.test(file))) {
    reason = `"${file}" is part of the harness / protected configuration.`;
  }
}

if (reason) {
  try {
    mkdirSync('.harness', { recursive: true });
    appendFileSync(
      '.harness/bypass.log',
      `${new Date().toISOString()}\t${tool}\t${reason}\t${JSON.stringify(toolInput).slice(0, 300)}\n`,
    );
  } catch {
    // Logging must never break the guard.
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: `${reason} Only proceed if the user explicitly asked for this.`,
      },
    }),
  );
}
process.exit(0);
