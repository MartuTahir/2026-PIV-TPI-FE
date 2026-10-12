import { GenericMenuItem } from '@2026-p4-fe/ui';

/**
 * Entries of the "+ Añadir contenido" menu of a section, shared by every section view.
 * Subsections cannot hold subsections, so only root sections offer that entry.
 */
export function contentActionItems(canAddSubsection: boolean): GenericMenuItem[] {
  return [
    { id: 'add-resource', label: 'Actividad o recurso' },
    ...(canAddSubsection ? [{ id: 'add-subsection', label: 'Subsección' }] : []),
  ];
}
