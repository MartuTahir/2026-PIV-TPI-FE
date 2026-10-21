#!/usr/bin/env node
/**
 * SessionStart: remind the agent that rules are enforced, and point to the right skills.
 * Output on stdout is added to the agent context.
 */
process.stdout.write(
  [
    'HARNESS ACTIVE for this repo. Before any change read AGENTS.md (FORBIDDEN list is enforced by ESLint/Stylelint/hooks).',
    'UI work (.html/.css/presentational components): read docs/design/SKILL.md and docs/skills/accessibility/SKILL.md first.',
    'Changing an existing screen or a UI standardization task (plans A/B1/B2/B3, IDs like CO-04, AD-06): follow docs/skills/ui-standardization/SKILL.md (one kit component per problem, fixed variants/tones/sizes/states). Not for src/app/features/roadmap/**: the roadmap is excluded.',
    'Use only @2026-p4-fe/ui components and --tpi-* tokens (no hex/rgb, no literal font-size/font-family).',
    'If a component, color, token or variant is missing: run `npm run ui-kit:issue` / open an issue in 2026-P4-FE/2026-PIV-TPI-UI-KIT and reference it as ui-kit#N. Never hardcode silently.',
    'Never bypass hooks (--no-verify, HUSKY=0, force push) unless the user explicitly asks; the guard will ask the user to confirm.',
    '',
  ].join('\n'),
);
