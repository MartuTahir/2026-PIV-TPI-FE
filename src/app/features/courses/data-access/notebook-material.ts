/**
 * Finding the section of a course source, so its viewer can open it. Courses answers a student
 * the contents of one section at a time (`all_sections` is for the teaching staff), and the viewer
 * only finds a file of a unit when the link says its section, as the course page does.
 */

/** A section of the course, as the sections listing answers it. */
export interface NotebookMaterialSection {
  readonly id: string;
  readonly title: string;
}

/**
 * The sections worth reading to find a source: the ones titled as its unit, or every one when
 * none is (a renamed unit). A source without a unit belongs to the course itself: none.
 * @param sections the active sections of the course
 * @param unit the title of the unit the notebook gave the source, if any
 * @returns the ids of the sections to look the content up in
 */
export function materialSectionCandidates(
  sections: readonly NotebookMaterialSection[],
  unit: string | null,
): string[] {
  if (unit === null) return [];
  const wanted = unit.trim().toLowerCase();
  const named = sections.filter(section => section.title.trim().toLowerCase() === wanted);
  return (named.length > 0 ? named : sections).map(section => section.id);
}

/**
 * The section that holds a content, among the contents read section by section.
 * @param bySection the contents of each section, by section id
 * @param contentId the content of the source
 * @returns the section id, or null when none of them holds it
 */
export function sectionHolding(
  bySection: Readonly<Record<string, readonly { readonly id: string }[]>>,
  contentId: string,
): string | null {
  const found = Object.entries(bySection).find(([, contents]) =>
    contents.some(content => content.id === contentId),
  );
  return found ? found[0] : null;
}
