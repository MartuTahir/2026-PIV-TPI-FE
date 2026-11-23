# PR #976 Markdown Review Corrections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Use superpowers:subagent-driven-development only if the user chooses delegation. Steps use checkbox (`- [ ]`) syntax for tracking. Never execute `git add` or `git commit`.

**Goal:** Address Jeronimo's blocking and recommended corrections on the sanitized Community Markdown renderer, preserving its security and code-block behavior.

**Architecture:** Keep `renderMarkdown` as the feature's renderer and the component as its presentation adapter. Retain the existing Monaco-provided transitive dependencies, normalize image tokens inside links, and supply translated external-link behavior through render options rather than embedding Spanish strings or application URLs in the renderer. Preserve raw-HTML escaping, DOMPurify and Angular sanitization, costly-input fallback, and `GenericCodeBlock`.

**Tech Stack:** Angular 22 standalone/zoneless, TypeScript 6.0.3, Marked 14.0.0, DOMPurify 3.4.8, Vitest 4.1.11, `@2026-p4-fe/ui` 0.10.0, `core/i18n`.

**Spec:** [Requested changes on PR #976](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/976#pullrequestreview-5604675042), submitted by `412157-1w1-Guemberena-Jeronimo` at 2026-10-21T18:54:09Z against `872fc11463e0bd636d7c75d18a571253d81ebfb3`. Local immutable input snapshot: `/home/juan/dev/TUP/TPI/test-evidence-c2-2-t4-20261021-release/review-5604675042/review.md`.

**User decisions:** No new dependencies may be added. Keep `marked` and `dompurify` supplied transitively by Monaco, which the team has decided to retain. Do not edit `package.json` or `package-lock.json`, add type packages, or replace the agreed dependency strategy. This overrides the reviewer's direct-dependency request. Follow the reviewer's requested external-link behavior: open external web destinations in a new tab, with `rel="noopener noreferrer"` and an accessible advance warning. This decision supersedes the initial suggestion to retain same-tab navigation.

## Global Constraints

- The user approved the remaining corrections after rejecting direct dependencies. Execute sequentially in the existing isolated feature clone; no new dependency or manifest/lockfile edit is authorized.
- Never execute `git add` or `git commit`. Give the user exact commands for the verified changes instead. Do not create/switch branches or publish comments, statuses, pushes or issues as a side effect of planning.
- Node 24.15 or newer within Node 24; `NODE_OPTIONS=--max-old-space-size=8192`. Re-read the canonical verify runbook at execution time. Its latest operational guidance also sets `VITEST_MAX_WORKERS=4` and low CPU/I/O priority.
- One heavy process at a time and at least 8 GB available RAM; coordinate through `/home/juan/dev/TUP/TPI/.heavy.lock`. No local `ng build`, hook bypasses, timeout increases or baseline changes to make checks pass.
- Keep logs and temporary previews outside the feature checkout. Check all tracked and untracked files before verification: this plan is an untracked Markdown file until the user stages it.
- `node_modules` in the current feature clone is shared by other clones. A clean installation must run in an independent temporary checkout, using the worktree skill and matching the final manifest/lockfile. Do not run `npm ci` against shared dependencies.
- Use the university token per command and retain the active work GitHub account. Private npm installation uses the runbook's temporary config with the literal `${GH_PKG_TOKEN}` placeholder; never `npm run auth` or token values on disk.
- Source, comments and repository documentation remain in English. UI copy and accessible names use `core/i18n`, with matching English keys in `es.json` and `en.json`; never import Transloco in this feature.
- Read `docs/design/SKILL.md` and its accessibility/Nielsen companions before UI changes. Use the installed Impeccable audit procedure and kit tokens/components. SkillHub tools were unavailable during planning; check again at execution.
- Do not expand this correction into thread/editor integration, shared UI-kit overrides, or a GitHub Actions billing/workflow change. Keep the PR Draft while outstanding release criteria remain.

## Verified Feedback Assessment

| Review item                       | Evidence at the reviewed SHA                                                                                                                                                                                           | Planned disposition                                                                                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Undeclared `marked` / `dompurify` | Both are imported directly but absent from root dependencies; installed versions are 14.0.0 / 3.4.8. Both packages ship their own TypeScript declarations.                                                             | Retain Monaco transitives per the explicit team decision. Document this disagreement in the response draft; do not change the manifest/lockfile or add types. Task 1. |
| Nested image anchors              | Browser evidence shows an empty outer anchor and a visible anchor to the image instead of the intended outer destination.                                                                                              | Fix before merge, with renderer and mounted-component regression tests. Task 2.                                                                                       |
| TestBed setup                     | The unchanged spec passed alone: 12/12, runner 1.55 s, command exit 0. Angular's unit-test builder initializes TestBed; `configureTestingModule` configures a module rather than replacing environment initialization. | Add the explicit setup requested for consistency; do not describe an initialization failure as reproduced. Task 3.                                                    |
| `Config` imported as a value      | DOMPurify has no runtime `Config`; however, transpilation with this repository's actual TS options already emits `import DOMPurify from 'dompurify'`.                                                                  | Make the type import explicit, including `Token` / `Tokens`; this improves clarity and portability rather than fixing a demonstrated current SyntaxError. Task 1.     |
| External links / new tab          | Same-tab links have no newly opened browsing context. Nevertheless, the user explicitly chose the reviewer's proposed new-tab behavior.                                                                                | Implement the requested policy with protected opener/referrer behavior and a localized warning. Task 4.                                                               |
| Image-link visual distinction     | Reviewer explicitly allows a follow-up. A `generic-icon` inserted into `[innerHTML]` would not instantiate an Angular component.                                                                                       | Record a small translated text-prefix follow-up; avoid raw icon markup or a new icon system. Follow-up section.                                                       |
| Draft status                      | PR remains Draft; prior audit also lists screen-reader/contrast/keyboard limitations.                                                                                                                                  | Keep Draft and report remaining acceptance evidence accurately. Task 5.                                                                                               |

Sources supporting the assessment: [Angular test utility APIs](https://angular.dev/guide/testing/utility-apis), [TypeScript import elision and `type`](https://www.typescriptlang.org/tsconfig/verbatimModuleSyntax.html), [DOMPurify 3.4.8 source](https://github.com/cure53/DOMPurify/tree/3.4.8), and [W3C guidance on new-tab warnings](https://www.w3.org/WAI/WCAG21/Techniques/general/G200). Local package sources and emitted JavaScript were also inspected.

## Review Focus

1. Linked images inside formatted labels or reference links must preserve one named outer destination, including multiple images; Task 2 tests these inputs.
2. Empty alt text and HTML/quote/entity content in image labels must stay readable without generating markup, handlers or automatic requests; Task 2 owns these assertions.
3. Encoded unsafe destinations and a safe image wrapped by an unsafe outer link must remain inert after both sanitizers; Tasks 2 and 4 cover them.
4. Relative, fragment, same-origin absolute, protocol-relative, `mailto:` and `tel:` destinations must receive the intended navigation policy without hardcoded hosts; Task 4 has an explicit matrix.
5. A language change must update the new-tab warning without losing the source/heading inputs, code-copy behavior or the outer destination; Tasks 3 and 4 cover the mounted component and final browser pass.

## File Map

| File                                                                                    | Responsibility / planned change                                                                         |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `src/app/features/community/data-access/markdown-renderer.ts`                           | Type imports, linked-image token normalization, optional external-link context and sanitizer allowlist. |
| `src/app/features/community/data-access/markdown-renderer.spec.ts`                      | Renderer regressions and safe/unsafe navigation matrix.                                                 |
| `src/app/features/community/ui/community-markdown/community-markdown.component.ts`      | Supply document base URI and reactive translated warning through `MarkdownRenderOptions`.               |
| `src/app/features/community/ui/community-markdown/community-markdown.component.spec.ts` | Explicit TestBed setup, rendered DOM semantics and language changes.                                    |
| `src/assets/i18n/es.json`, `src/assets/i18n/en.json`                                    | `community.markdown.opensInNewTab`.                                                                     |

No template/CSS change is expected for the visible text warning; if one becomes necessary, reassess it through the design skill rather than changing kit internals.

### Task 1: Preserve the Dependency Agreement and Make Type Imports Explicit

**Files:** Modify only `src/app/features/community/data-access/markdown-renderer.ts`; record the team decision in the reviewer-response draft outside the checkout.

**Interfaces:** Preserve `renderMarkdown(source: string | null | undefined, options?: MarkdownRenderOptions): MarkdownSegment[]` and every existing segment shape.

- [x] Keep `marked` and `dompurify` supplied transitively by Monaco. Inspect `npm ls marked dompurify` and the existing lockfile to confirm the dependency path; do not install or declare anything new.
- [x] Preserve and clarify the dependency comment: the team deliberately reuses Monaco's copies and retains Monaco. Remove the suggestion to declare packages directly if Monaco changes; dependency strategy changes require team agreement.
- [x] Import runtime `Lexer`, `Marked`, and `DOMPurify`; mark `Token`, `Tokens`, and `Config` explicitly as types. Both packages already ship types; add no `@types/*` packages.
- [x] Confirm `git diff -- package.json package-lock.json` is empty, and run the existing focused specs with the planned regression changes. Inspect emitted imports if necessary; no runtime `Config`, `Token` or `Tokens` import may remain. Do not add tests that merely mirror import syntax.

### Task 2: Preserve the Outer Link for Linked Images

**Files:** Modify `data-access/markdown-renderer.ts`, `data-access/markdown-renderer.spec.ts`, and `ui/community-markdown/community-markdown.component.spec.ts` under `src/app/features/community/`.

**Interfaces:** Add private `imagesAsLinkText(tokens: Token[]): Token[]`. It returns copied inline tokens, recursively replacing images inside a link label with escaped text tokens while preserving surrounding emphasis. Apply it to link tokens before HTML rendering. Standalone images keep their existing image-to-link renderer. No global `marked.use()` or temporary shared-renderer mutation.

- [x] Add failing renderer tests for `[![CI](https://example.com/status.svg)](https://example.com/build)` and its reference-link equivalent. Assert exactly one anchor, nonempty text `CI`, outer href `/build` on the example origin, no `<img>`, and no nested anchor.
- [x] Add formatted/multiple-image labels, empty alt text, HTML/entity/quote-containing labels, and an unsafe outer destination around a safe image. Empty alt falls back to the escaped image URL; unsafe outer href is removed while label text remains. Assert zero active tags/handlers and no new image node.
- [x] Add a mounted-component regression for the same linked-image input: after Angular `[innerHTML]` handling there is exactly one named anchor to the intended outer destination. Checking only `a a` is insufficient because the HTML parser repairs invalid nested anchors before queries run.
- [x] Run the focused specs and confirm the ordinary linked-image tests fail on the current implementation for the expected anchor count/destination reasons.
- [x] Implement the token normalization and run the same specs. Expected: all new and existing image/XSS/code/fallback tests pass; standalone image behavior and fenced code segment shapes remain unchanged.

### Task 3: Standardize Component TestBed Setup

**Files:** Modify `src/app/features/community/ui/community-markdown/community-markdown.component.spec.ts`.

**Interfaces:** Keep the existing `render(source, topHeadingLevel?)` helper. Add `beforeEach` with `TestBed.configureTestingModule({ imports: [CommunityMarkdownComponent], providers: [provideSwitchableI18n()] })`; Task 4 will consume this fake provider. The Angular builder retains responsibility for `initTestEnvironment()`.

- [x] Retain the planning baseline log: `/home/juan/dev/TUP/TPI/test-evidence-c2-2-t4-20261021-release/review-5604675042/component-baseline.log`. It proves that the initial spec passed alone; do not invent a failing-before result for a setup refactor.
- [x] Add explicit per-test configuration and organize Angular, external, kit, core and feature imports according to repository ordering. Provide the warning translation through `provideSwitchableI18n`, not a direct Transloco dependency.
- [x] Run the component spec alone, then together with the renderer spec, sequentially. Expected: all existing plus Task 2 regression tests pass, with no extra manual environment initialization and no fixture state leaking between tests.

### Task 4: Open External Web Links Safely with a Localized Warning

**Files:** Modify the renderer and its spec, component and its spec, and both `src/assets/i18n/{es,en}.json` dictionaries.

**Interfaces:** Extend `MarkdownRenderOptions` with optional `links?: MarkdownLinkContext`, where `MarkdownLinkContext` has readonly `baseUrl: string` and `newTabLabel: string`. Existing calls without this context retain their prior behavior; the mounted component always supplies it. Preserve `topHeadingLevel` and all segment shapes. Add private `applyLinkPolicy(html: string, context: MarkdownLinkContext): string` and pass options through the existing HTML-segment path.

**Policy decisions:**

- Resolve destinations with `new URL(href, context.baseUrl)`, never regex-based hostname matching or hardcoded application URLs. Only HTTP(S) destinations with a different origin get `_blank`; same-origin absolute URLs, relatives and fragments keep same-tab navigation. `mailto:` / `tel:` keep their protocol behavior. Protocol-relative URLs follow the resolved origin.
- External anchors receive exactly `target="_blank"` and `rel="noopener noreferrer"`. Append the translated warning as visible plain text inside the anchor, preserving its existing text/title; this also names the behavior for screen readers.
- Add `target` and `rel` to DOMPurify's explicit allowed attributes. Do not enable scripts, arbitrary data/ARIA attributes or `bypassSecurityTrustHtml`.
- Apply policy to already sanitized, inert HTML; create warning content as a text node, never concatenate unescaped translated HTML. Sanitize again before returning the HTML segment, so no post-processing occurs after the final DOMPurify pass. Angular remains the final independent sanitizer.
- The component obtains its base URL from injected `DOCUMENT.baseURI` and a reactive warning through `I18nPort.translate('community.markdown.opensInNewTab')`. It passes both into the existing computed rendering. No business service is introduced.
- Add copy: Spanish `(se abre en una pestaña nueva)` and English `(opens in a new tab)`. Existing warnings live in other feature namespaces; do not couple Community to those keys.

- [x] Add failing renderer tests with base `https://app.example/`: external HTTPS and HTTP, protocol-relative external, `/community`, `#answer`, same-origin absolute, `mailto:`, `tel:`, malformed URL, plain/encoded `javascript:` and `data:` inputs. Assert href/target/rel/warning for each intended outcome. Use example domains only in test fixtures.
- [x] Extend the linked-image regression: its outer destination receives the external policy once, with one warning and no inner link. Unsafe outer links remain inert without a new-tab warning. Ordinary safe image links receive the same external policy.
- [x] Add component tests proving target/rel survive Angular sanitization, the accessible label includes the warning, title/formatting are preserved, and switching the fake language updates the warning from Spanish to English without changing the source or heading level. Use the existing `provideSwitchableI18n()` helper, which selects the real dictionary by `lang()`; do not modify shared testing helpers. Include a label/translation containing markup characters to prove it is treated as text.
- [x] Run focused specs to confirm the new behavior is absent before implementation, then implement the context, policy, reactive adapter and dictionaries. Update existing whole-label expectations only where the newly appended warning intentionally changes them.
- [x] Run the same specs and dictionary parity tests. Expected: all pass; no warning or `_blank` on internal, protocol-handler or unsafe links. Re-run the costly-input cases to detect extra-parser performance regressions without loosening their thresholds.

### Task 5: Verify the Corrections and Prepare Review Evidence

**Files:** No further feature changes expected. Save logs, screenshots and response drafts outside the checkout; refresh PR evidence only when the user authorizes publication.

**Interfaces:** The final component still accepts `[source]` and `[topHeadingLevel]`; no production page must change to consume the corrections.

- [x] Review the final diff against the intended PR base. Read and account for any newer PR comments/head changes before executing; never silently apply this plan to a different SHA.
- [x] Run `npm run check:fast` on changed source files and `npm run ui:review:pr`, then the focused renderer/component/dictionary specs. Read all output; preserve failures and apply the canonical runbook's diagnosis/retry rules instead of weakening tests.
- [x] Re-read the verify runbook, fetch the remote target and `origin/develop` before `check:commits`, confirm Node/RAM/worker limits, and run the full `NODE_OPTIONS=--max-old-space-size=8192 VITEST_MAX_WORKERS=4 npm run verify` under low CPU/I/O priority and the heavy-process lock. Do not run a local production build.
- [x] In a temporary preview, test linked badges, unsafe links, internal/external navigation, keyboard activation, code copy/scroll and translated warnings in four modes and at 200%/320 CSS px. For an external link, verify a new browsing context and `window.opener === null`; use controlled local test origins rather than browsing untrusted payload destinations. Assert no automatic image fetch. Do not claim a screen-reader or physical-device pass if it was not performed.
- [x] Refresh the eight screenshots and audit with the final exact tree. Track the previously disclosed shared contrast and nested-code accessibility limitations separately; do not override kit internals or silently mark those findings resolved.
- [x] Prepare a reviewer-response draft covering each requested correction and the baseline nuances. There are no inline review threads to resolve; the input is one top-level `CHANGES_REQUESTED` review. No automatic replies/comments or resolution actions are part of this planning task.
- [x] Provide the user exact staging/commit commands for the verified changed-file list, with an English Conventional Commit such as `fix(community): address Markdown review feedback`. Never run those commands. A later authorized push must run its hooks and publish/confirm `local-verify` on the new remote SHA; the existing green status on `872fc1146` does not certify future changes.
- [x] Keep Draft until the review requirements and release criteria are satisfied. GitHub Actions previously did not start because of account billing/spending limits; recheck the actual current annotations before reporting a blocker. No workflow or branch-name workaround belongs in this correction.

## Follow-up Explicitly Allowed by the Reviewer

- [ ] Distinguish standalone image links visually with a translated text prefix, e.g. `Imagen: {{ label }}` / `Image: {{ label }}`. Use `core/i18n` and preserve the alt text and new-tab warning. Avoid writing a `generic-icon` tag into sanitized HTML: Angular does not instantiate components from `[innerHTML]`. This is a separate optional follow-up, not one of the two blocking corrections.
- [ ] Preserve the separate release checklist for actual screen-reader checks, shared kit/focus contrast, screenshot attachments and consuming-page integration. Thread/editor work remains in its own HUs; this plan does not implement those branches.

## Completion Evidence and Handoff

The correction is reviewable when the manifest/lockfile remain unchanged, Monaco still supplies both packages, linked images produce one correctly named destination, requested navigation attributes survive both sanitizers, localized warnings update, focused/full checks pass, and evidence names the exact resulting tree. Do not describe Draft/CI/accessibility items as complete merely because local unit tests pass.

Recommended execution: native, sequential implementation in this session following the user's approval of the remaining changes. The renderer changes share token/sanitizer paths, so one implementation context avoids overlapping edits. Delegation is optional and needs the user's choice; no subagents were used to prepare this plan.

Self-review: all seven review observations have a disposition; each of the five review-focus inputs has tests assigned. The dependency request is explicitly declined under the team agreement; source corrections and future publication remain distinct operations. Only the plan was changed during planning; implementation follows the user's approval.

## Execution Result — 2026-10-21

Implemented the approved corrections without changing dependencies, branches, history or remote PR/status state. The source tree remains uncommitted on `872fc11463e0bd636d7c75d18a571253d81ebfb3`.

- Focused renderer/component/dictionary check: 88/88 passed. `check:fast`, UI review and Impeccable detector passed.
- Full verify: exit 0 in 193 seconds; 1133 Angular files, 16373 tests passed, one expected failure and three todo; ESLint 0 errors / 97 existing warnings; four commit messages accepted; auxiliary tests 85 + 5 passed.
- Browser: 32 cases across four theme/appearance modes, native 200% zoom and narrow reflow, actual keyboard copy after switching language, new-tab opener/referrer protection and no automatic image requests. Eight screenshots saved; two inspected directly, including the corrected zoom framing.
- Independent source review: no Critical/Important defects. Two unit-coverage limitations remain documented; the mounted browser checks cover hostile linked images and clipboard after a language change.
- No current-tree `local-verify` status published. Screen-reader, shared kit/focus contrast and consuming-page integration release limitations remain separate from these corrections; PR stays Draft.

Evidence, command transcripts, response draft and user staging/commit commands: `/home/juan/dev/TUP/TPI/verify-logs/pr976-review-20261021/`.
