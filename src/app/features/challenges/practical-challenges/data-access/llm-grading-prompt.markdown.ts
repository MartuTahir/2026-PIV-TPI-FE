import { prettyJson, promptInputView } from './llm-grading-prompt.models';

/** Translates an i18n key; the two screens pass their own i18n port. */
export type PromptTranslate = (key: string, params?: Record<string, string | number>) => string;

/** The parts of a saved prompt the teacher reads. */
export interface PromptText {
  readonly promptTemplateVersion: string;
  readonly systemInstructions: string;
  readonly inputJson: string;
  readonly outputSchemaJson: string;
}

type PolicyBlock = 'base' | 'comments' | 'refactoring';

/**
 * Phrase each block of the platform policy has in the original English text. A translation is only
 * shown when the text the backend sent has exactly the blocks its template version promises, so a
 * text that changed is never shown under a translation that no longer describes it.
 */
const POLICY_MARKERS: Readonly<Record<PolicyBlock, string>> = {
  base: 'You evaluate repository programming solutions for Practical Challenges.',
  comments: 'Include a comments array',
  refactoring: 'This is a refactoring challenge',
};

/** The blocks that make up the policy of each template version, in the order the backend joins them. */
const POLICY_BLOCKS: Readonly<Record<string, readonly PolicyBlock[]>> = {
  'practical-grading-v1': ['base'],
  'practical-grading-v2': ['base', 'comments'],
  'practical-grading-v3': ['base', 'comments', 'refactoring'],
};

const KNOWN_PLACEHOLDERS: ReadonlySet<string> = new Set([
  'attempt.language',
  'attempt.frozen_statement',
  'attempt.file_path',
  'attempt.file_content',
  'sandbox.tests_total',
  'sandbox.case_outcomes_reported',
  'sandbox.case_outcomes_passed',
  'sandbox.case_outcomes_timed_out',
]);

const BASE_KEY = 'llmPromptApproval.';

/** Line breaks of the Markdown text. */
const NEW_LINE = String.fromCharCode(10);
const BLANK_LINE = NEW_LINE + NEW_LINE;

/** @returns the plain-language meaning of a `{{token}}`, or nothing when it is not a known one */
export function placeholderLabel(token: string, t: PromptTranslate): string {
  if (KNOWN_PLACEHOLDERS.has(token)) {
    return t(`${BASE_KEY}placeholders.${token.replace('.', '_')}`);
  }
  return token.startsWith('refactoring.') ? t(`${BASE_KEY}placeholders.refactoring`) : '';
}

/**
 * The platform policy in the language of the screen, or `null` when there is no translation that
 * matches the text received (an unknown template version, or a text that does not have the blocks
 * the version promises). The model always receives the original text; this is only for reading.
 */
export function readablePolicy(prompt: PromptText, t: PromptTranslate): string | null {
  const blocks = POLICY_BLOCKS[prompt.promptTemplateVersion];
  if (!blocks) return null;
  const present = (Object.keys(POLICY_MARKERS) as PolicyBlock[]).filter(block =>
    prompt.systemInstructions.includes(POLICY_MARKERS[block]),
  );
  if (present.length !== blocks.length || !blocks.every(block => present.includes(block))) {
    return null;
  }
  return blocks.map(block => t(`${BASE_KEY}policy.${block}`).trim()).join('\n\n');
}

/** Whether the response schema asks for comments on lines of the code. */
function schemaAsksForComments(outputSchemaJson: string): boolean {
  try {
    const schema = JSON.parse(outputSchemaJson) as { required?: unknown };
    return Array.isArray(schema.required) && schema.required.includes('comments');
  } catch {
    return false;
  }
}

/**
 * The prompt as one Markdown text, in the order the model reads it: the platform rules, the
 * criteria, the private guidance, the data each correction adds and the shape of the answer. The
 * markers of each attempt are named in plain words instead of `{{…}}` tokens. It is a reading aid:
 * what is approved is still the backend's own preview, fingerprint included.
 */
export function promptMarkdown(prompt: PromptText, t: PromptTranslate): string {
  return promptsMarkdown([prompt], t);
}

/**
 * The prompts of several AI items as one text: the rules and the shape of the answer once, then
 * the criteria of every item in order, and the guidance and the data without repeating any. Each
 * item is still evaluated with its own prompt; this is how the teacher reads all of them together.
 * @param prompts the prompts to read, in the order of the plan; the first one gives the rules
 * @param t translates an i18n key
 * @param weightOf the weight a prompt's criteria have in the plan; without it each criterion shows
 *        the weight its own rubric gives it
 */
export function promptsMarkdown(
  prompts: readonly PromptText[],
  t: PromptTranslate,
  weightOf?: (index: number) => number | null,
): string {
  const key = (name: string, params?: Record<string, string | number>): string =>
    t(BASE_KEY + name, params);
  const first = prompts[0];
  if (!first) return '';
  const parts = [
    '# ' + key('document.rules'),
    readablePolicy(first, t) ?? first.systemInstructions.trim(),
  ];
  const views = prompts.map(prompt => promptInputView(prompt.inputJson));
  const readable = views.flatMap((view, index) => (view ? [{ view, index }] : []));
  if (readable.length !== views.length) {
    return [
      ...parts,
      '# ' + key('document.criteria'),
      prompts.map(prompt => prettyJson(prompt.inputJson)).join(BLANK_LINE),
    ].join(BLANK_LINE);
  }
  const criteria = readable.flatMap(({ view, index }) =>
    view.criteria.map(criterion => ({ criterion, weight: weightOf?.(index) ?? criterion.weight })),
  );
  parts.push(
    '# ' + key('document.criteria'),
    criteria
      .map(
        ({ criterion, weight }, position) =>
          `${position + 1}. **${criterion.label}** (${key('criteria.weight', { weight })}): ${criterion.description}`,
      )
      .join(NEW_LINE),
  );
  const sections = new Map<string, string>();
  for (const { view } of readable) {
    for (const section of view.privateSections) {
      sections.set(
        `${section.title}|${section.content}`,
        `## ${section.title}${BLANK_LINE}${section.content.trim()}`,
      );
    }
  }
  if (sections.size > 0) {
    parts.push('# ' + key('document.guidance'), ...sections.values());
  }
  const placeholders = [...new Set(readable.flatMap(({ view }) => view.placeholders))];
  if (placeholders.length > 0) {
    parts.push(
      '# ' + key('document.data'),
      key('document.dataBody'),
      placeholders.map(token => `- ${placeholderLabel(token, t) || token}`).join(NEW_LINE),
    );
  }
  const withComments = prompts.some(prompt => schemaAsksForComments(prompt.outputSchemaJson));
  parts.push(
    '# ' + key('document.format'),
    key('document.formatBody') + (withComments ? ' ' + key('document.formatComments') : ''),
  );
  return parts.join(BLANK_LINE);
}
