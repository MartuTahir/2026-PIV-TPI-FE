import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
  GenericPageLoading,
} from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { userErrorMessage } from '../../data-access/http-error.utils';
import {
  CreateSectionRequest,
  SectionResponse,
  visibilityConfig,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { RichContentComponent } from '../../ui/rich-content/rich-content.component';
import { SectionMarkdownComponent } from '../../ui/section-markdown/section-markdown.component';
import { SectionResourcesContainerComponent } from '../cohort-general-page/section-resources-container.component';
import { contentActionItems as buildContentActionItems } from '../../ui/section-content-actions/section-content-actions';
import {
  SectionFormModalComponent,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';

/**
 * Container page showing the detail and materials of a single cohort section.
 *
 * Consumes GET /course-sections/{id} and sections list to render:
 * - Section header, title, badges, order, and rich content
 * - Subsections and activities / resources
 * - Navigation back to course general view and cross-jump to 3D Roadmap
 */
@Component({
  selector: 'app-cohort-section-detail-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericDropdown,
    GenericIcon,
    GenericPageLoading,
    PageComponent,
    RichContentComponent,
    SectionFormModalComponent,
    SectionMarkdownComponent,
    SectionResourcesContainerComponent,
    TPipe,
  ],
  template: `
    <!-- app-page draws the back link to the General crumb and the h1 with the section title. -->
    <app-page [title]="pageTitle()">
      @if (section()) {
        <div actions>
          <generic-button
            variant="primary"
            size="sm"
            [attr.aria-label]="'courses.sectionDetail.roadmapAria' | t"
            (click)="openInRoadmap()"
          >
            <span class="btn-content">
              <generic-icon name="star" [size]="14" />
              <span>{{ 'courses.sectionDetail.roadmap' | t }}</span>
            </span>
          </generic-button>
        </div>
      }
      <div class="detail-page">
        <generic-page-loading
          [title]="'courses.sectionDetail.loading' | t"
          [level]="2"
          [loading]="isLoading()"
        />

        <main class="detail-body" aria-live="polite">
          @if (isLoading()) {
            <!-- The page loading above keeps its live region mounted and shows the state. -->
          } @else if (error()) {
            <generic-callout tone="danger" [title]="'courses.sectionDetail.errorTitle' | t">
              <p>{{ 'courses.sectionDetail.errorBody' | t }}</p>
              <div class="retry-action">
                <generic-button variant="ghost" size="sm" (click)="reload()">
                  {{ 'common.actions.retry' | t }}
                </generic-button>
              </div>
            </generic-callout>
          } @else if (section(); as current) {
            <article class="section-detail">
              @if (!isStudent()) {
                <header class="detail-header">
                  <generic-badge
                    [tone]="visibility().tone"
                    appearance="soft"
                    size="sm"
                    [attr.aria-label]="visibility().ariaLabel | t"
                  >
                    <span class="badge-content">
                      <generic-icon [name]="visibility().icon" [size]="14" />
                      <span>{{ visibility().label | t }}</span>
                    </span>
                  </generic-badge>
                </header>
              }

              @if (markdownBody(); as markdown) {
                <app-section-markdown
                  class="section-description"
                  [markdown]="markdown"
                  [topHeadingLevel]="2"
                />
              } @else {
                <app-rich-content
                  class="section-description"
                  [html]="
                    sectionContent() ||
                    current.settings.content.html ||
                    current.description ||
                    ('courses.sectionCard.noDescription' | t)
                  "
                />
              }
              @if (canWrite() || current.accessState !== 'LOCKED') {
                <app-section-resources-container
                  [courseCohortId]="current.courseCohortId"
                  [courseSectionId]="current.id"
                />
              } @else {
                <p class="locked-message">
                  {{ 'courses.sectionDetail.lockedContentBody' | t }}
                </p>
              }
              @if (subsections().length > 0) {
                <section class="subsections" aria-labelledby="subsections-title">
                  <h2 id="subsections-title">{{ 'courses.sectionCard.subsections' | t }}</h2>
                  <div class="subsection-list">
                    @for (subsection of subsections(); track subsection.id) {
                      <generic-disclosure
                        class="subsection-card"
                        [title]="subsection.title"
                        [open]="isSubsectionOpen(subsection.id)"
                        (openChange)="setSubsectionOpen(subsection.id, $event)"
                      >
                        @if (subsection.description) {
                          <app-rich-content
                            class="subsection-description"
                            [html]="subsection.description"
                          />
                        }
                        @if (canWrite() || subsection.accessState !== 'LOCKED') {
                          <app-section-resources-container
                            [courseCohortId]="subsection.courseCohortId"
                            [courseSectionId]="subsection.id"
                          />
                        } @else {
                          <p class="locked-message">
                            {{ 'courses.sectionDetail.lockedContentBody' | t }}
                          </p>
                        }
                        @if (canWrite()) {
                          <generic-dropdown
                            [label]="'courses.sectionDetail.addResource' | t"
                            [items]="contentActionItems(false)"
                            (itemSelect)="handleContentAction(subsection, $event)"
                          />
                        }
                      </generic-disclosure>
                    }
                  </div>
                </section>
              }
              @if (canWrite()) {
                <div class="content-actions">
                  <generic-dropdown
                    [label]="'courses.contentActions.add' | t"
                    [items]="contentActionItems(currentDepth() < 5)"
                    (itemSelect)="handleContentAction(current, $event)"
                  />
                </div>
              }
            </article>
          } @else {
            <generic-callout tone="gold" [title]="'courses.sectionDetail.unavailableTitle' | t">
              <p>{{ 'courses.sectionDetail.unavailableBody' | t }}</p>
            </generic-callout>
          }
        </main>
      </div>
    </app-page>
    @if (isCreateSubsectionOpen()) {
      <app-section-form-modal
        mode="create"
        entityKind="subsection"
        [submitting]="isCreatingSubsection()"
        [requestError]="subsectionCreateError()"
        (submitted)="createSubsection($event)"
        (cancelled)="closeCreateSubsection()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .detail-page {
      display: grid;
      gap: 1.25rem;
    }

    .btn-content {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    .detail-body {
      min-height: 12rem;
    }

    .retry-action {
      margin-top: 0.75rem;
    }

    .section-detail {
      display: grid;
      gap: 1.25rem;
      padding: 1.5rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
    }

    .detail-header {
      display: flex;
      justify-content: flex-end;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .subsections {
      display: grid;
      gap: 0.75rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border-subtle);
    }

    .subsections h2 {
      margin: 0;
      font-size: 1rem;
    }

    .section-description,
    .subsection-description {
      color: var(--text-primary);
      line-height: 1.6;
    }

    .locked-message {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .section-description {
      padding: 0.5rem 0 1rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .subsection-list {
      display: grid;
      gap: 1rem;
    }

    .content-actions {
      display: flex;
      justify-content: center;
      padding-top: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSectionDetailPageComponent {
  private readonly service = inject(SectionsService);
  private readonly facade = inject(CohortContextFacade);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  /** Section identifier bound from the route parameter `:sectionId`. */
  readonly sectionId = input<string>();
  readonly canWrite = this.facade.canWrite;
  /** Students only reach visible sections, so the visibility badge is staff-only. */
  readonly isStudent = this.facade.isStudent;

  private readonly resource = this.service.getSectionById(() =>
    this.facade.canWrite() ? this.sectionId() : undefined,
  );
  private readonly sectionsResource = this.service.listCohortSections(
    () => this.facade.cohort()?.id ?? this.section()?.courseCohortId,
    () => 0,
    () => 50,
  );
  readonly settingsResource = this.service.getSectionSettings(() => this.sectionId());

  readonly section = computed(() => {
    if (this.resource.error()) return undefined;
    const base = this.facade.canWrite()
      ? this.resource.value()
      : (this.sectionsResource.value()?.content ?? []).find(item => item.id === this.sectionId());
    if (!base) return undefined;
    const settings = this.settingsResource.value();
    if (!settings) return base;
    return {
      ...base,
      settings: {
        ...base.settings,
        ...settings,
        content: settings.content ?? base.settings?.content,
        presentation: settings.presentation ?? base.settings?.presentation,
        navigation: settings.navigation ?? base.settings?.navigation,
        studentExperience: settings.studentExperience ?? base.settings?.studentExperience,
      },
    };
  });
  /** The `h1` of the page: the section title, or a generic name while it loads or fails. */
  readonly pageTitle = computed(() => {
    this.i18n.lang();
    return this.section()?.title ?? this.i18n.t('courses.sectionDetail.breadcrumbSection');
  });
  readonly sectionContent = computed(() => {
    const current = this.section();
    const settings = this.settingsResource.value();
    return (
      settings?.content?.html ?? current?.settings?.content?.html ?? current?.description ?? ''
    );
  });
  /**
   * The section text when it is shown from `settings.content` and was written in Markdown, so it is
   * rendered as Markdown here too and not as literal `#` and `**`. A section with a summary keeps
   * showing the summary first, as before.
   */
  readonly markdownBody = computed(() => {
    const current = this.section();
    if (!current) return '';
    const { format } = current.settings.content;
    const content = this.sectionContent();
    return format?.toUpperCase() === 'MARKDOWN' ? content : '';
  });
  readonly isLoading = computed(() =>
    this.facade.canWrite() ? this.resource.isLoading() : this.sectionsResource.isLoading(),
  );
  readonly error = computed(() =>
    this.facade.canWrite() ? this.resource.error() : this.sectionsResource.error(),
  );
  readonly visibility = computed(() => visibilityConfig(this.section()?.isVisible ?? false));
  readonly subsections = computed<readonly SectionResponse[]>(() => {
    const parentId = this.section()?.id;
    if (!parentId || this.sectionsResource.error()) return [];
    return (this.sectionsResource.value()?.content ?? [])
      .filter(section => section.parentSectionId === parentId)
      .sort((left, right) => left.orderIndex - right.orderIndex);
  });
  readonly currentDepth = computed(() => {
    const s = this.section();
    if (!s) return 1;
    let depth = 1;
    let current: SectionResponse | undefined = s;
    const all = this.sectionsResource.value()?.content ?? [];
    const byId = new Map(all.map(item => [item.id, item]));
    while (current?.parentSectionId) {
      depth++;
      current = byId.get(current.parentSectionId);
      if (!current || depth > 10) break;
    }
    return depth;
  });
  readonly isCreateSubsectionOpen = signal(false);
  readonly isCreatingSubsection = signal(false);
  readonly subsectionCreateError = signal('');
  readonly expandedSubsections = signal<ReadonlySet<string>>(new Set());

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      this.i18n.lang();
      const cohortId = this.facade.cohort()?.id ?? this.section()?.courseCohortId;
      return [
        {
          label: this.i18n.t('courses.nav.general'),
          path: cohortId ? `/courses/${cohortId}/general` : '/courses',
        },
        { label: this.section()?.title ?? this.i18n.t('courses.sectionDetail.breadcrumbSection') },
      ];
    });

    effect(() => {
      const error = this.resource.error();
      if (error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404)) {
        this.sectionsResource.reload();
      }
    });
  }

  isSubsectionOpen(subsectionId: string): boolean {
    return this.expandedSubsections().has(subsectionId);
  }

  setSubsectionOpen(subsectionId: string, open: boolean): void {
    const expanded = new Set(this.expandedSubsections());
    if (open) {
      expanded.add(subsectionId);
    } else {
      expanded.delete(subsectionId);
    }
    this.expandedSubsections.set(expanded);
  }

  contentActionItems(canAddSubsection: boolean): GenericMenuItem[] {
    this.i18n.lang();
    return buildContentActionItems(canAddSubsection, key => this.i18n.t(key));
  }

  handleContentAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'add-resource') {
      this.openResourceUpload(section);
      return;
    }
    if (item.id === 'add-repository') {
      this.openRepositoryBoard(section);
      return;
    }
    if (item.id === 'add-subsection' && this.currentDepth() < 5) {
      this.openCreateSubsection();
    }
  }

  openCreateSubsection(): void {
    if (!this.canWrite() || !this.section() || this.currentDepth() >= 5) return;
    this.subsectionCreateError.set('');
    this.isCreateSubsectionOpen.set(true);
  }

  closeCreateSubsection(): void {
    if (!this.isCreatingSubsection()) this.isCreateSubsectionOpen.set(false);
  }

  createSubsection(value: SectionFormValue): void {
    const parent = this.section();
    if (!parent || this.isCreatingSubsection()) return;
    const payload: CreateSectionRequest = {
      title: value.title,
      description: value.description,
      isVisible: value.isVisible,
      parentSectionId: parent.id,
    };
    this.isCreatingSubsection.set(true);
    this.subsectionCreateError.set('');
    this.service
      .createSection(parent.courseCohortId, payload)
      .pipe(finalize(() => this.isCreatingSubsection.set(false)))
      .subscribe({
        next: () => {
          this.isCreateSubsectionOpen.set(false);
          this.sectionsResource.reload();
        },
        error: (error: unknown) =>
          this.subsectionCreateError.set(
            userErrorMessage(
              error,
              this.i18n,
              this.i18n.t('courses.sectionDetail.createSubsectionError'),
            ),
          ),
      });
  }

  openResourceUpload(section: SectionResponse): void {
    void this.router.navigate(
      ['/courses', section.courseCohortId, 'general', 'sections', section.id, 'settings'],
      { queryParams: { tab: 'resources' } },
    );
  }

  /** «Repositorio de GitHub»: chooses what students see of a repository, then back here. */
  openRepositoryBoard(section: SectionResponse): void {
    void this.router.navigate(
      ['/courses', section.courseCohortId, 'general', 'sections', section.id, 'repository'],
      { queryParams: { returnUrl: this.router.url } },
    );
  }

  openInRoadmap(): void {
    const sec = this.section();
    const cohortId = this.facade.cohort()?.id ?? sec?.courseCohortId;
    if (cohortId && sec) {
      const rawRoadmap: unknown = this.router.parseUrl(this.router.url).queryParams['roadmap'];
      const roadmapId = typeof rawRoadmap === 'string' && rawRoadmap ? rawRoadmap : undefined;
      const queryParams = roadmapId ? { roadmap: roadmapId } : undefined;
      void this.router.navigate(['/roadmap/play', cohortId, sec.id], { queryParams });
    }
  }

  reload(): void {
    this.resource.reload();
  }

  goToCourses(): void {
    void this.router.navigate(['/courses']);
  }
}
