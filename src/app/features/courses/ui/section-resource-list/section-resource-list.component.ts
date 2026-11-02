import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCheckbox,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { contentPreviewKindOf } from '../../data-access/content-preview';
import {
  CourseContent,
  isPrivateRepository,
  repositoryName,
} from '../../data-access/course-content.models';
import {
  type PrerequisiteChip,
  PrerequisiteChipsComponent,
} from '../../../roadmap/ui/prerequisite-chips/prerequisite-chips.component';
import { RepositoryFolderTreeComponent } from '../repository-folder-tree/repository-folder-tree.component';

/** Part a row plays while a node of the unit is marked: the node, one it needs, or neither. */
export type DependencyRole = 'focus' | 'prerequisite' | 'dimmed' | null;

/** What the student's roadmap says about the reading node behind a listed row. */
export interface ResourceNodeInfo {
  /** Name of the reading node: the teacher's title, which may differ from the file's. */
  readonly name: string;
  readonly state: 'resolved' | 'available' | 'blocked' | 'loading';
  readonly chips: readonly PrerequisiteChip[];
  readonly modeKey: string | null;
}

/**
 * A listed row. Two reading nodes may point to the same file, so a row is a node when the file has
 * one (the key is the node's id) and the plain file otherwise (the key is the content's id).
 */
export interface ResourceEntry {
  readonly key: string;
  readonly content: CourseContent;
  readonly info?: ResourceNodeInfo;
}

/** Accessible list of ready resources assigned to one course section node. */
@Component({
  selector: 'app-section-resource-list',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCheckbox,
    GenericIcon,
    GenericSpinner,
    PrerequisiteChipsComponent,
    RepositoryFolderTreeComponent,
    TPipe,
  ],
  template: `
    @if (isLoading()) {
      <div class="resource-loading">
        <generic-spinner [label]="'courses.resourceList.loading' | t" />
      </div>
    } @else if (rows().length > 0 || showCompletion()) {
      <section
        class="resources"
        [class.flat]="!showHeading()"
        [attr.aria-label]="showHeading() ? ('courses.resourceList.aria' | t) : null"
      >
        @if (showHeading()) {
          <h4>{{ 'courses.resourceList.title' | t }}</h4>
        }
        <ul (mouseleave)="rowFocused.emit(null)">
          @for (row of rows(); track row.key; let isFirst = $first) {
            @let content = row.content;
            @let info = row.info;
            <li
              [id]="'course-resource-' + row.key"
              tabindex="-1"
              [class.dep-focus]="resourceRoles().get(row.key) === 'focus'"
              [class.dep-prerequisite]="resourceRoles().get(row.key) === 'prerequisite'"
              [class.dep-dimmed]="resourceRoles().get(row.key) === 'dimmed'"
              (mouseenter)="rowFocused.emit(row.key)"
              (focusin)="rowFocused.emit(row.key)"
              (focusout)="onRowFocusOut($event)"
            >
              <span class="resource-icon" aria-hidden="true">
                <generic-icon [name]="iconName(content)" [size]="20" />
              </span>
              <span class="resource-copy">
                <span class="resource-heading">
                  @if (info?.state === 'blocked') {
                    <generic-icon name="lock" [size]="16" aria-hidden="true" />
                  } @else if (info?.state === 'resolved') {
                    <generic-icon
                      class="resource-read-icon"
                      name="check"
                      [size]="16"
                      aria-hidden="true"
                    />
                  }
                  @if (info?.state === 'blocked') {
                    <span class="resource-title resource-title-blocked">{{ titleOf(row) }}</span>
                  } @else if (info?.state === 'loading') {
                    <span class="resource-title">{{ titleOf(row) }}</span>
                  } @else if (content.type === 'GITHUB_REPO') {
                    <!-- A repository opens its folders under its row, without leaving the page. -->
                    <generic-button
                      class="resource-title-link"
                      variant="link"
                      size="sm"
                      [ariaExpanded]="isExpanded(row)"
                      (click)="toggleExpanded(row)"
                    >
                      {{ titleOf(row) }}
                    </generic-button>
                  } @else if (opensInViewer(content)) {
                    <generic-button
                      class="resource-title-link"
                      variant="link"
                      size="sm"
                      [ariaLabel]="openAriaKey(content) | t: { title: titleOf(row) }"
                      (click)="openFileRequested.emit(content)"
                    >
                      {{ titleOf(row) }}
                    </generic-button>
                  } @else if (content.externalUrl; as url) {
                    <a
                      class="resource-title-link"
                      [href]="url"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {{ titleOf(row) }}
                      <span class="sr-only">{{ 'courses.resourceList.newTab' | t }}</span>
                    </a>
                  } @else {
                    <span class="resource-title">{{ titleOf(row) }}</span>
                  }
                  @if (info?.state === 'blocked') {
                    <generic-badge tone="gold" size="sm" class="resource-status-badge">
                      {{ 'courses.resourceList.blocked' | t }}
                    </generic-badge>
                  } @else if (info?.state === 'resolved') {
                    <generic-badge tone="success" size="sm" class="resource-status-badge">
                      {{ 'studentNodeStatus.read' | t }}
                    </generic-badge>
                  } @else if (info?.state === 'available') {
                    <generic-badge tone="neutral" size="sm" class="resource-status-badge">
                      {{ 'studentNodeStatus.pendingReading' | t }}
                    </generic-badge>
                  } @else if (info?.state === 'loading') {
                    <generic-badge tone="neutral" size="sm" class="resource-status-badge">
                      {{ 'roadmapNodes.studentStatus.loading' | t }}
                    </generic-badge>
                  }
                </span>
                <span class="resource-details">{{ detailsOf(row) }}</span>
                @if (info && info.chips.length) {
                  <app-prerequisite-chips
                    [prerequisites]="info.chips"
                    [modeKey]="info.modeKey"
                    (chosen)="prerequisiteChosen.emit($event)"
                  />
                }
              </span>
              @if (isFirst && showCompletion()) {
                <generic-checkbox
                  class="completion-control"
                  [label]="completionLabel()"
                  [description]="completionDescription()"
                  [checked]="completionChecked()"
                  [disabled]="completionDisabled()"
                  (checkedChange)="completionRequested.emit()"
                />
              }
              @if (
                content.type === 'GITHUB_REPO' &&
                info?.state !== 'blocked' &&
                info?.state !== 'loading' &&
                isExpanded(row)
              ) {
                <app-repository-folder-tree
                  class="repository-contents"
                  [contentId]="content.id"
                  [cohortId]="content.courseCohortId"
                  [sectionId]="content.courseSectionId"
                  [label]="'courses.repositoryTree.aria' | t: { title: titleOf(row) }"
                />
              }
            </li>
          }
          @if (showCompletion() && rows().length === 0) {
            <li class="completion-only">
              <generic-checkbox
                class="completion-control"
                [label]="completionLabel()"
                [description]="completionDescription()"
                [checked]="completionChecked()"
                [disabled]="completionDisabled()"
                (checkedChange)="completionRequested.emit()"
              />
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    .resource-loading {
      display: flex;
      justify-content: flex-start;
      padding-block: 0.75rem;
    }
    .resources {
      margin-top: 1rem;
    }
    .resources.flat {
      margin-top: 0;
    }
    h4 {
      margin: 0 0 0.6rem;
      color: var(--tpi-text);
      font-size: 0.9rem;
    }
    .completion-control {
      justify-self: end;
    }
    .repository-contents {
      grid-column: 1 / -1;
    }
    ul {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li.dep-focus,
    li[data-jump='true'] {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    li.dep-prerequisite {
      border-color: var(--tpi-primary);
    }
    li.dep-dimmed {
      opacity: 0.7;
    }
    li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 0.75rem;
      padding: 0.65rem 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
    }
    .resource-icon {
      display: grid;
      place-items: center;
      color: var(--tpi-primary);
    }
    .resource-copy {
      display: grid;
      min-width: 0;
      gap: 0.15rem;
    }
    .resource-title,
    .resource-title-link {
      overflow: hidden;
      color: var(--tpi-primary);
      font-weight: 700;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .resource-title-link {
      display: inline-flex;
      max-width: 100%;
      color: var(--tpi-primary);
      text-decoration: none;
    }
    .resource-title-link ::ng-deep .tpi-linkbtn {
      color: var(--tpi-primary);
      text-decoration: none;
    }
    .resource-heading {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: var(--space-2);
    }
    .resource-title,
    .resource-title-link {
      flex: 1 1 auto;
      min-width: 0;
    }
    .resource-status-badge {
      margin-left: auto;
      flex-shrink: 0;
    }
    .resource-read-icon,
    .resource-state-label.resource-state-read {
      color: var(--tpi-success);
    }
    .resource-title-blocked {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--tpi-text-secondary);
    }
    .resource-state-label {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
      font-weight: 600;
    }
    .resource-details {
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
    }
    @media (max-width: 560px) {
      li {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .completion-control {
        grid-column: 2;
        justify-self: start;
      }
      .resource-copy {
        min-width: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionResourceListComponent {
  readonly contents = input.required<readonly CourseContent[]>();
  readonly isLoading = input(false);
  /** Whether the list names itself «Recursos»; off when it is part of a longer list of nodes. */
  readonly showHeading = input(true);
  /** The rows to show, one per reading node; without it, one row per content. */
  readonly entries = input<readonly ResourceEntry[] | null>(null);
  protected readonly rows = computed<readonly ResourceEntry[]>(
    () => this.entries() ?? this.contents().map(content => ({ key: content.id, content })),
  );
  /** Id of the prerequisite node the student chose to go to. */
  readonly prerequisiteChosen = output<string>();
  /** Role of each row, by its key, while a node's prerequisites are marked; null at rest. */
  readonly resourceRoles = input<ReadonlyMap<string, DependencyRole>>(new Map());
  /** Key of the row under the pointer or the focus, or null when it leaves the list. */
  readonly rowFocused = output<string | null>();

  onRowFocusOut(event: FocusEvent): void {
    const row = event.currentTarget as HTMLElement;
    if (!row.contains(event.relatedTarget as Node | null)) this.rowFocused.emit(null);
  }
  readonly showCompletion = input(false);
  readonly completionLabel = input('');
  readonly completionDescription = input('');
  readonly completionChecked = input(false);
  readonly completionDisabled = input(false);
  /** Extra detail line for each resource (e.g. roadmap obligatoriedad and requirements). */
  readonly extraDetails = input<ReadonlyMap<string, string> | null>(null);
  /** A file, or a YouTube or Vimeo video, to show in the viewer page. */
  readonly openFileRequested = output<CourseContent>();
  readonly completionRequested = output<void>();

  private readonly i18n = inject(I18nPort);

  /** Keys of the repository rows open under their title; all start closed. */
  private readonly expanded = signal<ReadonlySet<string>>(new Set());

  protected isExpanded(row: ResourceEntry): boolean {
    return this.expanded().has(row.key);
  }

  protected toggleExpanded(row: ResourceEntry): void {
    const next = new Set(this.expanded());
    if (next.has(row.key)) next.delete(row.key);
    else next.add(row.key);
    this.expanded.set(next);
  }

  /**
   * Files, YouTube or Vimeo videos and GitHub repositories open in their viewer; any other address
   * opens in a new tab.
   */
  protected opensInViewer(content: CourseContent): boolean {
    return (
      content.type === 'FILE' ||
      content.type === 'GITHUB_REPO' ||
      contentPreviewKindOf(content) === 'video'
    );
  }

  /** Accessible name of the open action: what kind of thing it opens. */
  protected openAriaKey(content: CourseContent): string {
    if (content.type === 'FILE') return 'courses.resourceList.openFileAria';
    if (content.type === 'GITHUB_REPO') return 'courses.resourceList.openRepositoryAria';
    return 'courses.resourceList.openVideoAria';
  }

  protected iconName(content: CourseContent): ContentIconName {
    return contentIconName(content);
  }

  protected resourceDetails(content: CourseContent): string {
    const base = contentDetails(this.i18n, content);
    const extra = this.extraDetails()?.get(content.id);
    return extra ? `${base} · ${extra}` : base;
  }

  /** The node's name when the row is a node, the file's title otherwise. */
  protected titleOf(row: ResourceEntry): string {
    return row.info?.name ?? row.content.title;
  }

  /** The file's own title joins the details when the node is called something else. */
  protected detailsOf(row: ResourceEntry): string {
    const details = this.resourceDetails(row.content);
    return row.info?.name && row.info.name !== row.content.title
      ? `${row.content.title} · ${details}`
      : details;
  }
}

/** Icon of a section resource: what kind of file or link it is. */
export type ContentIconName = 'pdf' | 'folder' | 'link' | 'video';

export function contentIconName(content: CourseContent): ContentIconName {
  if (content.type === 'LINK') return 'link';
  if (content.type === 'VIDEO_EXTERNAL') return 'video';
  // The kit has no repository icon: a repository reads as a folder of files.
  if (content.type === 'GITHUB_REPO') return 'folder';
  return content.contentType === 'application/pdf' ? 'pdf' : 'folder';
}

/** Second line of a section resource. */
export function contentDetails(i18n: I18nPort, content: CourseContent): string {
  if (content.type === 'LINK') return i18n.t('courses.resourceList.externalLink');
  if (content.type === 'VIDEO_EXTERNAL') return i18n.t('courses.resourceList.externalVideo');
  if (content.type === 'GITHUB_REPO') {
    const name = repositoryName(content);
    if (name && isPrivateRepository(content)) {
      return i18n.t('courses.resourceList.repositoryPrivate', { name });
    }
    return name
      ? i18n.t('courses.resourceList.repository', { name })
      : i18n.t('courses.resourceList.repositoryUnnamed');
  }
  return i18n.t('courses.resourceList.file', { size: fileSize(i18n, content.size) });
}

function fileSize(i18n: I18nPort, size: number | null): string {
  if (size === null) return i18n.t('courses.resourceList.sizeUnavailable');
  if (size < 1024 * 1024) return String(Math.max(1, Math.round(size / 1024)) + ' KB');
  return String((size / (1024 * 1024)).toFixed(1) + ' MB');
}
