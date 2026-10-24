import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericButton, GenericCheckbox, GenericIcon, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { contentPreviewKindOf } from '../../data-access/content-preview';
import { CourseContent } from '../../data-access/course-content.models';
import {
  type PrerequisiteChip,
  PrerequisiteChipsComponent,
} from '../../../roadmap/ui/prerequisite-chips/prerequisite-chips.component';

/** What the student's roadmap says about the reading node behind a listed content. */
/** Part a row plays while a node of the unit is marked: the node, one it needs, or neither. */
export type DependencyRole = 'focus' | 'prerequisite' | 'dimmed' | null;

export interface ResourceNodeInfo {
  readonly state: 'resolved' | 'available' | 'blocked';
  readonly chips: readonly PrerequisiteChip[];
  readonly modeKey: string | null;
}

/** Accessible list of ready resources assigned to one course section node. */
@Component({
  selector: 'app-section-resource-list',
  standalone: true,
  imports: [
    GenericButton,
    GenericCheckbox,
    GenericIcon,
    GenericSpinner,
    PrerequisiteChipsComponent,
    TPipe,
  ],
  template: `
    @if (isLoading()) {
      <div class="resource-loading">
        <generic-spinner [label]="'courses.resourceList.loading' | t" />
      </div>
    } @else if (contents().length > 0 || showCompletion()) {
      <section class="resources" [attr.aria-label]="'courses.resourceList.aria' | t">
        <h4>{{ 'courses.resourceList.title' | t }}</h4>
        <ul (mouseleave)="rowFocused.emit(null)">
          @for (content of contents(); track content.id; let isFirst = $first) {
            <li
              [id]="'course-resource-' + content.id"
              [class.dep-focus]="resourceRoles().get(content.id) === 'focus'"
              [class.dep-prerequisite]="resourceRoles().get(content.id) === 'prerequisite'"
              [class.dep-dimmed]="resourceRoles().get(content.id) === 'dimmed'"
              (mouseenter)="rowFocused.emit(content.id)"
              (focusin)="rowFocused.emit(content.id)"
              (focusout)="onRowFocusOut($event)"
            >
              <span class="resource-icon" aria-hidden="true">
                <generic-icon [name]="iconName(content)" [size]="20" />
              </span>
              <span class="resource-copy">
                @let info = resourceNodes().get(content.id);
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
                    <span class="resource-title resource-title-blocked">{{ content.title }}</span>
                  } @else if (opensInViewer(content)) {
                    <generic-button
                      class="resource-title-link"
                      variant="link"
                      size="sm"
                      [ariaLabel]="
                        (content.type === 'FILE'
                          ? 'courses.resourceList.openFileAria'
                          : 'courses.resourceList.openVideoAria'
                        ) | t: { title: content.title }
                      "
                      (click)="openFileRequested.emit(content)"
                    >
                      {{ content.title }}
                    </generic-button>
                  } @else if (content.externalUrl; as url) {
                    <a
                      class="resource-title-link"
                      [href]="url"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {{ content.title }}
                      <span class="sr-only">{{ 'courses.resourceList.newTab' | t }}</span>
                    </a>
                  } @else {
                    <span class="resource-title">{{ content.title }}</span>
                  }
                  @if (info?.state === 'blocked') {
                    <span class="resource-state-label">
                      {{ 'courses.resourceList.blocked' | t }}
                    </span>
                  } @else if (info?.state === 'resolved') {
                    <span class="resource-state-label resource-state-read">
                      {{ 'courses.resourceList.read' | t }}
                    </span>
                  }
                </span>
                <span class="resource-details">{{ resourceDetails(content) }}</span>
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
            </li>
          }
          @if (showCompletion() && contents().length === 0) {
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
    h4 {
      margin: 0 0 0.6rem;
      color: var(--tpi-text);
      font-size: 0.9rem;
    }
    .completion-control {
      justify-self: end;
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
      opacity: 0.55;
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
  /** Roadmap state and prerequisites of each content that is a reading node, by content id. */
  readonly resourceNodes = input<ReadonlyMap<string, ResourceNodeInfo>>(new Map());
  /** Id of the prerequisite node the student chose to go to. */
  readonly prerequisiteChosen = output<string>();
  /** Role of each listed content while a node's prerequisites are marked; null at rest. */
  readonly resourceRoles = input<ReadonlyMap<string, DependencyRole>>(new Map());
  /** Content under the pointer or the focus, or null when it leaves the list. */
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
  /** A file, or a YouTube or Vimeo video, to show in the viewer page. */
  readonly openFileRequested = output<CourseContent>();
  readonly completionRequested = output<void>();

  private readonly i18n = inject(I18nPort);

  /** Files and YouTube or Vimeo videos open in the viewer; any other address opens in a new tab. */
  protected opensInViewer(content: CourseContent): boolean {
    return content.type === 'FILE' || contentPreviewKindOf(content) === 'video';
  }

  protected iconName(content: CourseContent): ContentIconName {
    return contentIconName(content);
  }

  protected resourceDetails(content: CourseContent): string {
    return contentDetails(this.i18n, content);
  }
}

/** Icon of a section resource: what kind of file or link it is. */
export type ContentIconName = 'pdf' | 'folder' | 'link' | 'video';

export function contentIconName(content: CourseContent): ContentIconName {
  if (content.type === 'LINK') return 'link';
  if (content.type === 'VIDEO_EXTERNAL') return 'video';
  return content.contentType === 'application/pdf' ? 'pdf' : 'folder';
}

/** Second line of a section resource. */
export function contentDetails(i18n: I18nPort, content: CourseContent): string {
  if (content.type === 'LINK') return i18n.t('courses.resourceList.externalLink');
  if (content.type === 'VIDEO_EXTERNAL') return i18n.t('courses.resourceList.externalVideo');
  return i18n.t('courses.resourceList.file', { size: fileSize(i18n, content.size) });
}

function fileSize(i18n: I18nPort, size: number | null): string {
  if (size === null) return i18n.t('courses.resourceList.sizeUnavailable');
  if (size < 1024 * 1024) return String(Math.max(1, Math.round(size / 1024)) + ' KB');
  return String((size / (1024 * 1024)).toFixed(1) + ' MB');
}
