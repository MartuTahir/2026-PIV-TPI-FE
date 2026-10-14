import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericButton, GenericCheckbox, GenericIcon, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseContent } from '../../data-access/course-content.models';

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
          @for (content of contents(); track content.id) {
            <li>
              <span class="resource-icon" aria-hidden="true">
                <generic-icon [name]="iconName(content)" [size]="20" />
              </span>
              <span class="resource-copy">
                @if (content.type === 'FILE') {
                  <generic-button
                    class="resource-title-link"
                    variant="link"
                    size="sm"
                    [disabled]="openingContentId() !== null"
                    [ariaLabel]="'courses.resourceList.openFileAria' | t: { title: content.title }"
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
            </li>
          }
          @if (showCompletion() && contents().length === 0) {
            <generic-checkbox
              class="completion-control"
              [label]="completionLabel()"
              [description]="completionDescription()"
              [checked]="completionChecked()"
              [disabled]="completionDisabled()"
              (checkedChange)="completionRequested.emit()"
            />
          }
        </div>
        @if (contents().length > 0) {
          <ul>
            @for (content of contents(); track content.id; let isFirst = $first) {
              <li>
                <span class="resource-icon" aria-hidden="true">
                  <generic-icon [name]="iconName(content)" [size]="20" />
                </span>
                <span class="resource-copy">
                  @if (content.type === 'FILE') {
                    <generic-button
                      class="resource-title-link"
                      variant="link"
                      size="sm"
                      [disabled]="openingContentId() !== null"
                      [ariaLabel]="'Abrir archivo ' + content.title + ' en una pestaña nueva'"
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
                      <span class="sr-only">en una pestaña nueva</span>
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
          </ul>
        }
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
    .resources-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.6rem;
    }
    h4 {
      margin: 0;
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
      color: var(--tpi-text);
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
  readonly openingContentId = input<string | null>(null);
  readonly showCompletion = input(false);
  readonly completionLabel = input('');
  readonly completionDescription = input('');
  readonly completionChecked = input(false);
  readonly completionDisabled = input(false);
  readonly openFileRequested = output<CourseContent>();
  readonly completionRequested = output<void>();

  private readonly i18n = inject(I18nPort);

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

/** Second line of a section resource: «Archivo · 240 KB», «Enlace externo»... */
export function contentDetails(i18n: I18nPort, content: CourseContent): string {
  if (content.type === 'LINK') return i18n.t('courses.resourceList.externalLink');
  if (content.type === 'VIDEO_EXTERNAL') return i18n.t('courses.resourceList.externalVideo');
  return i18n.t('courses.resourceList.file', { size: fileSize(i18n, content.size) });
}

function fileSize(i18n: I18nPort, size: number | null): string {
  if (size === null) return i18n.t('courses.resourceList.sizeUnavailable');
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
