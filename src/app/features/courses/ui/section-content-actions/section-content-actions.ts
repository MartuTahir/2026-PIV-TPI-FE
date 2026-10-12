import { GenericMenuItem } from '@2026-p4-fe/ui';

/**
 * Entries of the "+ Add content" menu of a section, shared by every section view.
 * Subsections cannot hold subsections, so only root sections offer that entry.
 * `translate` resolves the i18n key of each label.
 */
export function contentActionItems(
  canAddSubsection: boolean,
  translate: (key: string) => string,
): GenericMenuItem[] {
  return [
    { id: 'add-resource', label: translate('courses.contentActions.resource') },
    ...(canAddSubsection
      ? [{ id: 'add-subsection', label: translate('courses.contentActions.subsection') }]
      : []),
  ];
}
