/**
 * Panels of the routed challenge form, in display order.
 * The id is used as the tab id, the panel id and the `data-form-view` marker;
 * creation and edition share them so both pages expose the same navigation.
 */
export const CHALLENGE_FORM_SECTIONS = [
  { id: 'basic', labelKey: 'challengeForm.basicInformation' },
  { id: 'details', labelKey: 'challengeForm.optionalDetails' },
] as const;

/** Settings panels; each id matches one group of the settings form. */
export const CHALLENGE_SETTINGS_SECTIONS = [
  'window',
  'grading',
  'rewards',
  'items',
  'lives',
  'visibility',
] as const;

/** Whether the panel is rendered by the settings form instead of the page itself. */
export function isChallengeSettingsSection(id: string): boolean {
  return (CHALLENGE_SETTINGS_SECTIONS as readonly string[]).includes(id);
}

/** Whether the id matches any panel of the form, including the publication one. */
export function isChallengeFormPanel(id: string): boolean {
  return (
    id === 'publish' ||
    CHALLENGE_FORM_SECTIONS.some(section => section.id === id) ||
    isChallengeSettingsSection(id)
  );
}
