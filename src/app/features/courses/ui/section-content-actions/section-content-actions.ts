import { GenericMenuItem } from '@2026-p4-fe/ui';

/**
 * Entries of the "+ Add content" menu of a section, shared by every section view.
 * Sections and subsections can hold child subsections up to a depth of 5 levels.
 * Only the views that edit the roadmap of the section offer challenges: authoring a new one in the
 * Motor, and attaching one that already exists through the node dialog.
 * `translate` resolves the i18n key of each label.
 */
export function contentActionItems(
  canAddSubsection: boolean,
  translate: (key: string) => string,
  canAddChallenge = false,
): GenericMenuItem[] {
  return [
    { id: 'add-resource', label: translate('courses.contentActions.resource') },
    ...(canAddChallenge
      ? [
          {
            id: 'create-challenge',
            label: translate('courses.contentActions.createChallenge'),
          },
          { id: 'add-challenge', label: translate('courses.contentActions.addChallenge') },
        ]
      : []),
    ...(canAddSubsection
      ? [{ id: 'add-subsection', label: translate('courses.contentActions.subsection') }]
      : []),
  ];
}
