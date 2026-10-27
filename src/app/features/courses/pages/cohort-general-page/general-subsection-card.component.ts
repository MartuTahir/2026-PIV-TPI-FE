import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { GenericBadge, GenericDropdown, GenericIcon, GenericMenuItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  SectionBlockedBy,
  SectionResponse,
  VisibilityConfig,
  visibilityConfig,
} from '../../data-access/section.models';
import { contentActionItems as buildContentActionItems } from '../../ui/section-content-actions/section-content-actions';
import { RichContentComponent } from '../../ui/rich-content/rich-content.component';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { resourceCountOf } from '../../data-access/section-resource-counts';
import { SectionCardAction } from './general-section-card.component';
import { SectionResourcesContainerComponent } from './section-resources-container.component';

/**
 * Recursive presentational component for a subsection at any depth (from level 2 up to 5).
 * Emits action events upwards to the parent card and page.
 */
@Component({
  selector: 'app-general-subsection-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericDropdown,
    GenericIcon,
    RichContentComponent,
    SectionResourcesContainerComponent,
    TPipe,
    forwardRef(() => GeneralSubsectionCardComponent),
  ],
  template: `
    <article
      class="subsection-card tpi-studs"
      [class.locked-node]="studentView() && isLocked(subsection())"
      [style.--depth]="depth()"
    >
      <header class="subsection-header">
        <span class="subsection-icon" aria-hidden="true">
          <generic-icon name="book" [size]="18" />
        </span>
        <div class="subsection-copy">
          <div class="subsection-heading">
            <h5 class="subsection-title">{{ subsection().title }}</h5>
            @if (studentView() && isLocked(subsection())) {
              <generic-badge tone="neutral" size="sm">
                <span class="badge-content">
                  <generic-icon name="lock" [size]="14" />
                  {{ 'courses.sectionCard.locked' | t }}
                </span>
              </generic-badge>
            } @else if (!studentView()) {
              <generic-badge [tone]="visibilityConfig(subsection()).tone" size="sm">
                {{ visibilityConfig(subsection()).label | t }}
              </generic-badge>
            }
          </div>
          @if (subsection().description) {
            <app-rich-content class="subsection-desc" [html]="subsection().description" />
          }
          @if (statsList().length > 0) {
            <div class="subsection-stats">
              @for (stat of statsList(); track stat; let isLast = $last) {
                <span class="stat">{{ stat }}</span>
                @if (!isLast) {
                  <span class="stat-separator" aria-hidden="true">·</span>
                }
              }
            </div>
          }
          @if (!roadmapOnly() && restrictionsOf(subsection()).length > 0) {
            <section
              class="section-restrictions"
              [attr.aria-label]="
                'courses.sectionCard.restrictionsAria' | t: { title: subsection().title }
              "
            >
              <span class="restriction-heading">
                <generic-icon
                  name="lock"
                  [size]="16"
                  [label]="'courses.sectionCard.restrictionsIcon' | t"
                />
                {{ 'courses.sectionCard.restrictionsHeading' | t }}
              </span>
              <ul>
                @for (summary of restrictionsOf(subsection()); track summary) {
                  <li>
                    <generic-icon
                      name="lock"
                      [size]="14"
                      [label]="'courses.sectionCard.locked' | t"
                    />
                    <span>{{ summary }}</span>
                  </li>
                }
              </ul>
            </section>
          }
          @if (studentView() && isLocked(subsection())) {
            <p class="locked-message">{{ lockedMessage(subsection()) }}</p>
          }
        </div>
        @if (canWrite()) {
          <generic-dropdown
            iconOnly
            [label]="'courses.sectionCard.subsectionActions' | t: { title: subsection().title }"
            align="right"
            [items]="sectionActionItems(subsection())"
            (itemSelect)="onSectionAction(subsection(), $event)"
          />
        }
      </header>

      @if (!studentView() || !isLocked(subsection())) {
        <app-section-resources-container
          #subsectionResources
          [courseCohortId]="subsection().courseCohortId"
          [courseSectionId]="subsection().id"
          [roadmapOnly]="roadmapOnly()"
          [roadmapUnitId]="roadmapOnly() ? subsection().id : null"
          [linkedCourseSectionId]="subsection().linkedCourseSectionId"
          [editNodes]="canWrite()"
          [sectionTitle]="subsection().title"
          [showCompletion]="canToggleCompletion(subsection())"
          [completionLabel]="completionLabel(subsection())"
          [completionDescription]="completionDescription(subsection())"
          [completionChecked]="subsection().isCompleted ?? false"
          [completionDisabled]="isCompletionPending(subsection())"
          (completionRequested)="completionRequested.emit(subsection())"
        />
        @if (canWrite()) {
          <div class="content-actions subsection-actions">
            <generic-dropdown
              [label]="'courses.contentActions.add' | t"
              [items]="contentActionItems(depth() < 5, !!subsectionResources.unit())"
              (itemSelect)="onContentAction(subsection(), $event, subsectionResources)"
            />
          </div>
        }
      }

      @if (childSubsections().length > 0) {
        <div class="nested-subsections-list">
          @for (child of childSubsections(); track child.id) {
            <app-general-subsection-card
              [subsection]="child"
              [depth]="depth() + 1"
              [roadmapOnly]="roadmapOnly()"
              [subsectionsByParent]="subsectionsByParent()"
              [canWrite]="canWrite()"
              [studentView]="studentView()"
              [completingSectionId]="completingSectionId()"
              [blockedBy]="blockedBy()"
              [completionEligibleSectionIds]="completionEligibleSectionIds()"
              [restrictions]="restrictions()"
              [mutatingId]="mutatingId()"
              (action)="action.emit($event)"
              (completionRequested)="completionRequested.emit($event)"
            />
          }
        </div>
      }
    </article>
  `,
  styles: `
    :host {
      display: block;
    }

    .subsection-card {
      /* Follows the appearance like the unit around it: square in arcade, rounded in sober. */
      display: grid;
      gap: 0.65rem;
      padding: 0.95rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: color-mix(in srgb, var(--tpi-text) 3%, var(--tpi-surface));
      border-left: 3px solid
        color-mix(in srgb, var(--tpi-primary) calc(100% - (var(--depth, 2) - 2) * 15%), transparent);
    }

    .subsection-card.locked-node {
      border-style: dashed;
      border-color: color-mix(in srgb, var(--tpi-border) 80%, transparent);
      background: color-mix(in srgb, var(--tpi-text) 2%, var(--tpi-surface));
    }

    :root:not([data-appearance='sober']) .subsection-card {
      border-width: var(--border-width);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-card);
    }

    :root:not([data-appearance='sober']) .subsection-title {
      font-family: var(--font-display);
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }

    @media (prefers-reduced-motion: no-preference) {
      :root:not([data-appearance='sober']) .subsection-card {
        transition:
          transform 120ms var(--ease-out),
          box-shadow 120ms var(--ease-out);
      }

      :root:not([data-appearance='sober']) .subsection-card:hover {
        box-shadow: 4px 4px 0 var(--tpi-text);
        transform: translate(-1px, -1px);
      }
    }

    .subsection-header {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
    }

    .subsection-icon {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border-radius: var(--radius-control);
      color: var(--tpi-primary);
      background: color-mix(in srgb, var(--tpi-primary) 12%, transparent);
      flex-shrink: 0;
    }

    .subsection-copy {
      flex: 1;
      min-width: 0;
    }

    .subsection-heading {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .subsection-title {
      margin: 0;
      color: var(--tpi-text);
      font-size: 1.05rem;
      font-weight: 600;
      line-height: 1.3;
    }

    .subsection-desc {
      margin-top: 0.25rem;
      color: var(--tpi-text-secondary);
      font-size: 0.85rem;
      line-height: 1.45;
    }

    .section-restrictions {
      margin-top: 0.5rem;
      padding: 0.5rem 0.75rem;
      border-radius: var(--radius-control);
      background: color-mix(in srgb, var(--tpi-warning, #f59e0b) 10%, transparent);
      border: 1px solid color-mix(in srgb, var(--tpi-warning, #f59e0b) 25%, transparent);
    }

    .restriction-heading {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-weight: 600;
      font-size: 0.8rem;
      color: var(--tpi-text);
    }

    .section-restrictions ul {
      margin: 0.25rem 0 0;
      padding-left: 1.25rem;
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
    }

    .locked-message {
      margin: 0.4rem 0 0;
      font-size: 0.82rem;
      color: var(--tpi-danger);
    }

    .content-actions.subsection-actions {
      display: flex;
      justify-content: flex-start;
      margin-top: 0.35rem;
    }

    .nested-subsections-list {
      display: grid;
      gap: 0.65rem;
      margin-top: 0.5rem;
      padding-left: 0.85rem;
      border-left: 1px dashed var(--tpi-border);
    }

    .subsection-stats {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
      margin-top: 0.25rem;
      flex-wrap: wrap;
    }

    .subsection-stats .stat-separator {
      color: var(--tpi-text-secondary);
      opacity: 0.6;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneralSubsectionCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly store = inject(RoadmapStore, { optional: true });

  readonly subsection = input.required<SectionResponse>();
  readonly depth = input<number>(2);
  readonly roadmapOnly = input(false);
  readonly subsectionsByParent = input<(parentId: string) => readonly SectionResponse[]>(() => []);
  readonly canWrite = input(false);
  readonly studentView = input(false);
  readonly completingSectionId = input<string | null>(null);
  readonly blockedBy = input<ReadonlyMap<string, readonly SectionBlockedBy[]>>(new Map());
  readonly completionEligibleSectionIds = input<ReadonlySet<string>>(new Set());
  readonly restrictions = input<Record<string, readonly string[]>>({});
  readonly mutatingId = input<string | null>(null);
  /** Published resources per section id, read once by the page; null while they load. */
  readonly resourceCounts = input<ReadonlyMap<string, number> | null>(null);

  readonly action = output<SectionCardAction>();
  readonly completionRequested = output<SectionResponse>();
  private readonly resourcesContainer = viewChild(SectionResourcesContainerComponent);

  readonly childSubsections = computed(() => this.subsectionsByParent()(this.subsection().id));
  readonly canAddSubsection = computed(() => this.depth() < 5 && this.canWrite());

  /** Descriptive stats list for the subsection (child subsections, resources, challenges). */
  readonly statsList = computed<readonly string[]>(() => {
    this.i18n.lang();
    const stats: string[] = [];

    const subsectionsCount = this.childSubsections().length;
    if (subsectionsCount > 0) {
      stats.push(
        this.i18n.t(
          subsectionsCount === 1
            ? 'courses.sectionCard.subsectionsOne'
            : 'courses.sectionCard.subsectionsMany',
          { count: subsectionsCount },
        ),
      );
    }

    const unit = this.store?.unitOfCourseSection(this.subsection().title, this.subsection().id);
    // Published resources of Courses, the ones the section lists; null while they load.
    const readyResources = resourceCountOf(this.resourceCounts(), this.subsection().id);
    if (unit) {
      const theoryNodes = unit.activities.filter(a => a.type === 'theory');
      const linkedContentIds = new Set(theoryNodes.map(n => n.contentId).filter(Boolean));
      const materials = this.store?.materialChoicesOf(unit.id);
      const unlinkedMaterials =
        materials?.status === 'ready'
          ? materials.materials.filter(m => !linkedContentIds.has(m.contentId))
          : [];
      const resourcesCount = readyResources ?? theoryNodes.length + unlinkedMaterials.length;

      const challengesCount = unit.activities.filter(
        a =>
          a.type === 'theoretical-challenge' ||
          a.type === 'practical-challenge' ||
          a.type === 'boss',
      ).length;

      if (resourcesCount > 0) {
        stats.push(
          this.i18n.t(
            resourcesCount === 1
              ? 'courses.sectionCard.resourcesOne'
              : 'courses.sectionCard.resourcesMany',
            { count: resourcesCount },
          ),
        );
      }

      if (challengesCount > 0) {
        stats.push(
          this.i18n.t(
            challengesCount === 1
              ? 'courses.sectionCard.challengesOne'
              : 'courses.sectionCard.challengesMany',
            { count: challengesCount },
          ),
        );
      }
    } else if (readyResources) {
      // The backend activity count only holds Courses quizzes, which no screen lists any more.
      stats.push(
        this.i18n.t(
          readyResources === 1
            ? 'courses.sectionCard.resourcesOne'
            : 'courses.sectionCard.resourcesMany',
          { count: readyResources },
        ),
      );
    }

    return stats;
  });

  isLocked(section: SectionResponse): boolean {
    if (!this.studentView()) return false;
    return (
      section.accessState === 'LOCKED' ||
      (this.blockedBy().get(section.id)?.length ?? 0) > 0 ||
      (section.blockedBy?.length ?? 0) > 0
    );
  }

  canToggleCompletion(section: SectionResponse): boolean {
    if (!this.studentView() || this.isLocked(section)) return false;
    return this.completionEligibleSectionIds().has(section.id);
  }

  isCompletionPending(section: SectionResponse): boolean {
    return this.completingSectionId() === section.id;
  }

  completionLabel(section: SectionResponse): string {
    return this.i18n.t(
      section.isCompleted
        ? 'courses.sectionCard.completion.completed'
        : 'courses.sectionCard.completion.mark',
    );
  }

  completionDescription(section: SectionResponse): string {
    return this.isCompletionPending(section)
      ? this.i18n.t('courses.sectionCard.completion.updating')
      : '';
  }

  restrictionsOf(section: SectionResponse): readonly string[] {
    return this.restrictions()[section.id] ?? [];
  }

  lockedMessage(section: SectionResponse): string {
    const prerequisites = this.blockedBy().get(section.id) ?? section.blockedBy ?? [];
    if (prerequisites.length > 0) {
      return this.i18n.t('courses.sectionCard.lockedPrerequisites', {
        titles: prerequisites.map(p => p.title).join(', '),
      });
    }
    return this.restrictionsOf(section)[0] ?? this.i18n.t('courses.sectionCard.lockedUnavailable');
  }

  visibilityConfig(section: SectionResponse): VisibilityConfig {
    return visibilityConfig(section.isVisible);
  }

  /**
   * The Courses sync turns a subsection into a zone of the roadmap (HU-58): it offers challenges
   * once that zone is there, the same as a section with its unit.
   */
  contentActionItems(canAddSubsection: boolean, hasUnit = true): GenericMenuItem[] {
    this.i18n.lang();
    const items = buildContentActionItems(canAddSubsection, key => this.i18n.t(key), hasUnit);
    // A repository is a content of Courses: a unit of its own roadmap publishes none.
    return this.roadmapOnly() && !this.subsection().linkedCourseSectionId
      ? items.filter(item => item.id !== 'add-repository')
      : items;
  }

  onContentAction(
    section: SectionResponse,
    item: GenericMenuItem,
    resources: SectionResourcesContainerComponent,
  ): void {
    if (item.id === 'add-challenge') {
      resources.addChallenge();
      return;
    }
    // A resource opens the node dialog on a new reading; outside the roadmap, its resources page.
    if (item.id === 'add-resource') {
      if (resources.addContent() || this.roadmapOnly()) return;
    }
    this.action.emit({ section, item });
  }

  sectionActionItems(section: SectionResponse): GenericMenuItem[] {
    this.i18n.lang();
    const disabled = this.mutatingId() === section.id;
    if (this.roadmapOnly()) {
      return [
        { id: 'edit', label: this.i18n.t('courses.sectionCard.menu.edit'), disabled },
        { id: 'unit-rules', label: this.i18n.t('courses.sectionCard.menu.unitRules'), disabled },
        {
          id: 'visibility',
          label: this.i18n.t(
            section.isVisible ? 'courses.sectionCard.menu.hide' : 'courses.sectionCard.menu.show',
          ),
          disabled,
        },
        {
          id: 'delete',
          label: this.i18n.t('courses.sectionCard.menu.delete'),
          disabled,
          danger: true,
        },
      ];
    }
    return [
      { id: 'view', label: this.i18n.t('courses.sectionCard.menu.view'), disabled },
      { id: 'settings', label: this.i18n.t('courses.sectionCard.menu.settings'), disabled },
      {
        id: 'visibility',
        label: this.i18n.t(
          section.isVisible ? 'courses.sectionCard.menu.hide' : 'courses.sectionCard.menu.show',
        ),
        disabled,
      },
      {
        id: 'delete',
        label: this.i18n.t('courses.sectionCard.menu.delete'),
        disabled,
        danger: true,
      },
    ];
  }

  onSectionAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'unit-rules') {
      this.resourcesContainer()?.openUnitRules();
      return;
    }
    this.action.emit({ section, item });
  }
}
