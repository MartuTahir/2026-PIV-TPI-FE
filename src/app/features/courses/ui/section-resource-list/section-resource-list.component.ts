import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericButton, GenericCheckbox, GenericIcon, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { contentPreviewKindOf } from '../../data-access/content-preview';
import { CourseContent, repositoryName } from '../../data-access/course-content.models';

/** Accessible list of ready resources assigned to one course section node. */
@Component({
  selector: 'app-section-resource-list',
  standalone: true,
  imports: [GenericButton, GenericCheckbox, GenericIcon, GenericSpinner, TPipe],
  template: `
    @if (isLoading()) {
      <div class="resource-loading">
        <generic-spinner [label]="'courses.resourceList.loading' | t" />
      </div>
    } @else if (contents().length > 0 || showCompletion()) {
      <section class="resources" [attr.aria-label]="'courses.resourceList.aria' | t">
        <h4>{{ 'courses.resourceList.title' | t }}</h4>
        <ul>
          @for (content of contents(); track content.id; let isFirst = $first) {
            <li>
              <span class="resource-icon" aria-hidden="true">
                <generic-icon [name]="iconName(content)" [size]="20" />
              </span>
              <span class="resource-copy">
                @if (opensInViewer(content)) {
                  <generic-button
                    class="resource-title-link"
                    variant="link"
                    size="sm"
                    [ariaLabel]="openAriaKey(content) | t: { title: content.title }"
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
                <span class="resource-details">{{ resourceDetails(content) }}</span>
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
      text-decoration: underline;
    }
    .resource-title-link ::ng-deep .tpi-linkbtn {
      color: var(--tpi-primary);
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
  readonly showCompletion = input(false);
  readonly completionLabel = input('');
  readonly completionDescription = input('');
  readonly completionChecked = input(false);
  readonly completionDisabled = input(false);
  /** A file, a YouTube or Vimeo video, or a GitHub repository, to show in its viewer page. */
  readonly openFileRequested = output<CourseContent>();
  readonly completionRequested = output<void>();

  private readonly i18n = inject(I18nPort);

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
    return contentDetails(this.i18n, content);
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
