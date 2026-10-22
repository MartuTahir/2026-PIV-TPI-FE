import { Forum } from './community.models';

/** Minimal shape the forum ordering needs; a draft that is not saved yet has a `null` id. */
export interface ForumOrderKey {
  id: string | null;
  title: string;
  displayOrder: number;
}

/** One row of the selector preview, in the order the selector will show it. */
export interface ForumOrderPreviewEntry extends ForumOrderKey {
  /** True for the forum being created or edited (its values come from the form, not the server). */
  isDraft: boolean;
  isArchived: boolean;
  /** 1-based position in the selector. */
  position: number;
}

/**
 * Same order the backend lists forums in: `displayOrder` ascending, then title, then id.
 * The backend breaks title ties with the database collation; `localeCompare` is the closest
 * client-side approximation and only matters for the preview.
 */
export function compareForums(a: ForumOrderKey, b: ForumOrderKey): number {
  return (
    a.displayOrder - b.displayOrder ||
    a.title.localeCompare(b.title) ||
    (a.id ?? '').localeCompare(b.id ?? '')
  );
}

/**
 * Builds the list the selector will show once the draft is saved. In edit mode the draft
 * replaces the forum with the same id (and keeps its archived flag); in create mode it is added.
 * Does not mutate `forums`.
 */
export function previewForumOrder(
  forums: readonly Forum[],
  draft: ForumOrderKey,
): ForumOrderPreviewEntry[] {
  const replaced = draft.id === null ? undefined : forums.find(forum => forum.id === draft.id);
  const others = forums.filter(forum => forum.id !== draft.id);

  const entries = [
    ...others.map(forum => ({
      id: forum.id,
      title: forum.title,
      displayOrder: forum.displayOrder,
      isDraft: false,
      isArchived: forum.isArchived,
    })),
    {
      id: draft.id,
      title: draft.title,
      displayOrder: draft.displayOrder,
      isDraft: true,
      isArchived: replaced?.isArchived ?? false,
    },
  ];

  return entries.sort(compareForums).map((entry, index) => ({ ...entry, position: index + 1 }));
}
