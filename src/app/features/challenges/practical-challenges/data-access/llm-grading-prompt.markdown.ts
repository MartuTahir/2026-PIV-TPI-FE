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
  const key = (name: string, params?: Record<string, string | number>): string =>
    t(BASE_KEY + name, params);
  const rules = readablePolicy(prompt, t) ?? prompt.systemInstructions.trim();
  const parts = ['# ' + key('document.rules'), rules];
  const view = promptInputView(prompt.inputJson);
  if (!view) {
    return [...parts, '# ' + key('document.criteria'), prettyJson(prompt.inputJson)].join('\n\n');
  }
  parts.push(
    '# ' + key('document.criteria'),
    view.criteria
      .map(
        (criterion, index) =>
          `${index + 1}. **${criterion.label}** (${key('criteria.weight', { weight: criterion.weight })}): ${criterion.description}`,
      )
      .join('\n'),
  );
  if (view.privateSections.length > 0) {
    parts.push(
      '# ' + key('document.guidance'),
      ...view.privateSections.map(section => `## ${section.title}\n\n${section.content.trim()}`),
    );
  }
  if (view.placeholders.length > 0) {
    parts.push(
      '# ' + key('document.data'),
      key('document.dataBody'),
      view.placeholders.map(token => `- ${placeholderLabel(token, t) || token}`).join('\n'),
    );
  }
  parts.push(
    '# ' + key('document.format'),
    key('document.formatBody') +
      (schemaAsksForComments(prompt.outputSchemaJson) ? ' ' + key('document.formatComments') : ''),
  );
  return parts.join('\n\n');
}
