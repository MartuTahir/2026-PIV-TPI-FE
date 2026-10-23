/**
 * A resource of a Courses section as the roadmap nodes list shows it. Every resource is a reading
 * node of the unit: a file is linked to its node by `contentId`, a link or video by its URL.
 * The page that embeds the list builds these from its own content, so the roadmap does not depend
 * on the Courses contracts.
 */
export interface SectionResource {
  /** Courses content id: the `contentId` of the reading node of a file. */
  readonly id: string;
  readonly title: string;
  readonly kind: 'FILE' | 'LINK' | 'VIDEO';
  /** Icon of the UI kit for the kind of resource. */
  readonly icon: 'pdf' | 'folder' | 'link' | 'video';
  /** Second line as Courses writes it: «Archivo · 240 KB», «Enlace externo». */
  readonly detail: string;
  /** Address of a link or video; null for a file, which is opened through Courses. */
  readonly url: string | null;
  /** An HTML page written in the platform: its code is edited apart, not in the node dialog. */
  readonly htmlPage?: boolean;
}
