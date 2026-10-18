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
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CreateSectionRequest,
  SectionResponse,
  visibilityConfig,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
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
    GenericBreadcrumb,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericDropdown,
    GenericIcon,
    GenericSpinner,
    SectionFormModalComponent,
    SectionResourcesContainerComponent,
    TPipe,
  ],
  template: `
    <section class="detail-page">
      <generic-breadcrumb
        [items]="breadcrumbItems()"
        [showHome]="true"
        (homeClick)="goToCourses()"
        (itemClick)="navigateBreadcrumb($event)"
      />

      <nav class="detail-top-nav" [attr.aria-label]="'courses.sectionDetail.navAria' | t">
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          {{ 'courses.sectionDetail.back' | t }}
        </generic-button>

        @if (section()) {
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
        }
      </nav>

      <main class="detail-body" aria-live="polite">
        @if (isLoading()) {
          <div
            class="state-container"
            [attr.aria-label]="'courses.sectionDetail.loadingAria' | t"
            aria-busy="true"
          >
            <generic-spinner [label]="'courses.sectionDetail.loading' | t" />
          </div>
        } @else if (error()) {
          <generic-callout tone="red" [title]="'courses.sectionDetail.errorTitle' | t">
            <p>{{ 'courses.sectionDetail.errorBody' | t }}</p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                {{ 'courses.common.retry' | t }}
              </generic-button>
            </div>
          </generic-callout>
        } @else if (section(); as current) {
          <article class="section-detail">
            <header class="detail-header">
              <div class="header-main">
                <h1 class="detail-title">{{ current.title }}</h1>
              </div>
              @if (!isStudent()) {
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
              }
            </header>

            <div
              class="section-description rich-content"
              [innerHTML]="
                current.description ||
                current.settings.content.html ||
                ('courses.sectionCard.noDescription' | t)
              "
            ></div>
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
                        <div
                          class="subsection-description rich-content"
                          [innerHTML]="subsection.description"
                        ></div>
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
    </section>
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

    .detail-top-nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .btn-content {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    .detail-body {
      min-height: 12rem;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 4rem 1rem;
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
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding-bottom: 0;
    }

    .header-main {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
    }

    .detail-title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      overflow-wrap: anywhere;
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

    .rich-content :where(p, ul, ol, pre, blockquote, table) {
      margin: 0 0 0.75rem;
    }

    .rich-content :where(h1, h2, h3, h4, h5, h6) {
      margin: 0 0 0.5rem;
      color: var(--text-primary);
      line-height: 1.25;
    }

    .rich-content :where(ul, ol) {
      padding-inline-start: 1.5rem;
    }

    .rich-content :where(a) {
      color: var(--tpi-primary);
      text-decoration: underline;
      text-underline-offset: 0.15em;
    }

    .rich-content :where(button) {
      padding: 0.45rem 0.75rem;
      color: var(--text-primary);
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 0.375rem;
    }

    .rich-content :where(pre) {
      max-width: 100%;
      overflow-x: auto;
      padding: 0.75rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 0.375rem;
    }

    .rich-content :where(table) {
      width: 100%;
      border-collapse: collapse;
    }

    .rich-content :where(th, td) {
      padding: 0.5rem;
      text-align: start;
      border: 1px solid var(--border-subtle);
    }

    .rich-content :where(th) {
      color: var(--text-primary);
      background: var(--bg-surface);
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

  readonly section = computed(() => {
    if (this.resource.error()) return undefined;
    if (this.facade.canWrite()) return this.resource.value();
    return (this.sectionsResource.value()?.content ?? []).find(
      item => item.id === this.sectionId(),
    );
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
        error: () =>
          this.subsectionCreateError.set(
            this.i18n.t('courses.sectionDetail.createSubsectionError'),
          ),
      });
  }

  openResourceUpload(section: SectionResponse): void {
    void this.router.navigate(
      ['/courses', section.courseCohortId, 'general', 'sections', section.id, 'settings'],
      { queryParams: { tab: 'resources' } },
    );
  }

  openInRoadmap(): void {
    const sec = this.section();
    const cohortId = this.facade.cohort()?.id ?? sec?.courseCohortId;
    if (cohortId && sec) {
      void this.router.navigate(['/roadmap/play', cohortId, sec.id]);
    }
  }

  reload(): void {
    this.resource.reload();
  }

  readonly breadcrumbItems = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    const sec = this.section();
    return [
      { id: 'general', label: this.i18n.t('courses.nav.general'), icon: 'folder' },
      {
        id: 'section',
        label: sec?.title ?? this.i18n.t('courses.sectionDetail.breadcrumbSection'),
        icon: 'scroll',
      },
    ];
  });

  navigateBreadcrumb(item: GenericBreadcrumbItem): void {
    if (item.id === 'general') {
      this.goBack();
    }
  }

  goToCourses(): void {
    void this.router.navigate(['/courses']);
  }

  goBack(): void {
    const cohortId = this.facade.cohort()?.id ?? this.section()?.courseCohortId;
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'general']);
    } else {
      void this.router.navigate(['/courses']);
    }
  }
}
