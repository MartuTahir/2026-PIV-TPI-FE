import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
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
import { GeneralSubsectionCardComponent } from './general-subsection-card.component';
import { SectionResourcesContainerComponent } from './section-resources-container.component';

/** A menu action picked on a section or on one of its subsections. */
export interface SectionCardAction {
  readonly section: SectionResponse;
  readonly item: GenericMenuItem;
}

/**
 * One root section of the cohort overview, with its subsections.
 * The page owns the data and handles every action; the card only renders it and reports the
 * picked menu entry. It embeds the smart resources container, so it lives next to it in the page
 * folder instead of in `ui/`, which must not import from `pages/`.
 */
@Component({
  selector: 'app-general-section-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericDropdown,
    GenericIcon,
    GeneralSubsectionCardComponent,
    SectionResourcesContainerComponent,
    TPipe,
  ],
  template: `
    <article
      class="section-card"
      [class.compact]="section().settings.presentation.displayStyle === 'COMPACT'"
      [class.banner]="section().settings.presentation.displayStyle === 'BANNER'"
      [style.--section-accent]="section().settings.presentation.accentColor"
    >
      @if (studentView() && isLocked(section())) {
        <div
          class="section-disclosure locked-node"
          [attr.aria-label]="'courses.sectionCard.lockedContent' | t"
        >
          <div class="section-summary">
            <span class="section-index" aria-hidden="true">
              {{ (position() + 1).toString().padStart(2, '0') }}
            </span>
            <div class="section-summary-copy">
              <span class="section-heading">
                <span class="section-title">{{ section().title }}</span>
                @if (section().accessState === 'LOCKED') {
                  <generic-badge tone="neutral" size="sm">
                    <span class="badge-content">
                      <generic-icon name="lock" [size]="14" />
                      {{ 'courses.sectionCard.locked' | t }}
                    </span>
                  </generic-badge>
                }
              </span>
              <span
                class="section-description"
                [innerHTML]="section().description || ('courses.sectionCard.noDescription' | t)"
              ></span>
              @if (restrictionsOf(section()).length > 0) {
                <section
                  class="section-restrictions"
                  [attr.aria-label]="
                    'courses.sectionCard.restrictionsAria' | t: { title: section().title }
                  "
                >
                  <span class="restriction-heading">
                    <generic-icon name="lock" [size]="16" />
                    {{ 'courses.sectionCard.restrictionsHeading' | t }}
                  </span>
                  <ul>
                    @for (summary of restrictionsOf(section()); track summary) {
                      <li>
                        <generic-icon name="lock" [size]="14" />
                        <span>{{ summary }}</span>
                      </li>
                    }
                  </ul>
                </section>
              }
            </div>
            <svg class="section-chevron" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>
          <p class="locked-message">
            {{ lockedMessage(section()) }}
          </p>
          @if (subsections().length > 0) {
            <section
              class="locked-subsections"
              [attr.aria-label]="'courses.sectionCard.subsections' | t"
            >
              <h4>{{ 'courses.sectionCard.subsections' | t }}</h4>
              <div class="subsection-list">
                @for (subsection of subsections(); track subsection.id) {
                  <app-general-subsection-card
                    [subsection]="subsection"
                    [depth]="2"
                    [subsectionsByParent]="subsectionsByParent()"
                    [canWrite]="canWrite()"
                    [studentView]="studentView()"
                    [completingSectionId]="completingSectionId()"
                    [blockedBy]="blockedByMap()"
                    [completionEligibleSectionIds]="completionEligibleSectionIds()"
                    [restrictions]="restrictions()"
                    [mutatingId]="mutatingId()"
                    (action)="action.emit($event)"
                    (completionRequested)="completionRequested.emit($event)"
                  />
                }
              </div>
            </section>
          }
        </div>
      } @else {
        <details
          class="section-disclosure"
          [open]="sectionExpanded()"
          [attr.open]="sectionExpanded() ? '' : null"
          (toggle)="setSectionExpanded($event)"
        >
          <summary
            class="section-summary"
            [class.can-drag]="canWrite()"
            [class.has-menu]="canWrite()"
            (pointerdown)="onSummaryPointerDown($event)"
            (pointermove)="onSummaryPointerMove($event)"
            (click)="onSummaryClick($event)"
          >
            @if (canWrite()) {
              <span class="drag-handle" aria-hidden="true">
                <!-- ui-review: decorative handle (aria-hidden); the kit has no grip/drag icon yet. -->
                <svg viewBox="0 0 24 24">
                  <circle cx="9" cy="6" r="1.7" />
                  <circle cx="15" cy="6" r="1.7" />
                  <circle cx="9" cy="12" r="1.7" />
                  <circle cx="15" cy="12" r="1.7" />
                  <circle cx="9" cy="18" r="1.7" />
                  <circle cx="15" cy="18" r="1.7" />
                </svg>
              </span>
            }
            <span class="section-index" aria-hidden="true">
              {{ (position() + 1).toString().padStart(2, '0') }}
            </span>
            <div class="section-summary-copy">
              <span class="section-heading">
                <span class="section-title">{{ section().title }}</span>
                <span class="section-chevron" aria-hidden="true">⌄</span>
                @if (!studentView()) {
                  <generic-badge [tone]="visibilityConfig(section()).tone" size="sm">
                    {{ visibilityConfig(section()).label | t }}
                  </generic-badge>
                }
                @if (!section().settings.navigation.displayInCourseIndex) {
                  <generic-badge tone="gold" appearance="outline" size="sm">
                    {{ 'courses.sectionCard.outOfIndex' | t }}
                  </generic-badge>
                }
              </span>
              <span
                class="section-description"
                [innerHTML]="section().description || ('courses.sectionCard.noDescription' | t)"
              ></span>
              @if (restrictionsOf(section()).length > 0) {
                <section
                  class="section-restrictions"
                  [attr.aria-label]="
                    'courses.sectionCard.restrictionsAria' | t: { title: section().title }
                  "
                >
                  <span class="restriction-heading">
                    <generic-icon name="lock" [size]="16" />
                    {{ 'courses.sectionCard.restrictionsHeading' | t }}
                  </span>
                  <ul>
                    @for (summary of restrictionsOf(section()); track summary) {
                      <li>
                        <generic-icon name="lock" [size]="14" />
                        <span>{{ summary }}</span>
                      </li>
                    }
                  </ul>
                </section>
              }
            </div>

            @if (activityCount(section()) > 0 || subsections().length > 0) {
              <span
                class="section-stats"
                [attr.aria-label]="'courses.sectionCard.statsAria' | t: { title: section().title }"
              >
                @if (activityCount(section()) > 0) {
                  <span class="stat">
                    {{ 'courses.sectionCard.activities' | t: { count: activityCount(section()) } }}
                  </span>
                }
                @if (subsections().length > 0) {
                  <span class="stat">
                    {{
                      'courses.sectionCard.subsectionsCount' | t: { count: subsections().length }
                    }}
                  </span>
                }
              </span>
            }
          </summary>

          @if (sectionExpanded()) {
            <div
              class="section-expanded"
              (pointerdown)="$event.stopPropagation()"
              (mousedown)="$event.stopPropagation()"
            >
              <div class="section-body">
                @if (section().settings.content.html) {
                  @if (section().settings.content.format === 'HTML') {
                    <div
                      class="section-content rich-content"
                      [innerHTML]="section().settings.content.html"
                    ></div>
                  } @else {
                    <p class="section-content plain-text">
                      {{ section().settings.content.html }}
                    </p>
                  }
                }
                @if (!studentView() || sectionExpanded()) {
                  <app-section-resources-container
                    #rootResources
                    [courseCohortId]="section().courseCohortId"
                    [courseSectionId]="section().id"
                    [editNodes]="canWrite()"
                    [sectionTitle]="section().title"
                    [showCompletion]="canToggleCompletion(section())"
                    [completionLabel]="completionLabel(section())"
                    [completionDescription]="completionDescription(section())"
                    [completionChecked]="section().isCompleted ?? false"
                    [completionDisabled]="isCompletionPending(section())"
                    (completionRequested)="completionRequested.emit(section())"
                  />
                  @if (canWrite()) {
                    <div class="content-actions">
                      <generic-dropdown
                        [label]="'courses.contentActions.add' | t"
                        [items]="contentActionItems(true)"
                        (itemSelect)="onContentAction(section(), $event, rootResources)"
                      />
                    </div>
                  }
                }
                @if (subsections().length > 0) {
                  <section
                    class="subsections"
                    [attr.aria-label]="
                      'courses.sectionCard.subsectionsAria' | t: { title: section().title }
                    "
                  >
                    <h4>{{ 'courses.sectionCard.subsections' | t }}</h4>
                    <div class="subsection-list">
                      @for (subsection of subsections(); track subsection.id) {
                        <app-general-subsection-card
                          [subsection]="subsection"
                          [depth]="2"
                          [subsectionsByParent]="subsectionsByParent()"
                          [canWrite]="canWrite()"
                          [studentView]="studentView()"
                          [completingSectionId]="completingSectionId()"
                          [blockedBy]="blockedByMap()"
                          [completionEligibleSectionIds]="completionEligibleSectionIds()"
                          [restrictions]="restrictions()"
                          [mutatingId]="mutatingId()"
                          (action)="action.emit($event)"
                          (completionRequested)="completionRequested.emit($event)"
                        />
                      }
                    </div>
                  </section>
                }
              </div>
            </div>
          }
        </details>
      }
      @if (canWrite()) {
        <div
          class="section-menu-slot"
          (pointerdown)="$event.stopPropagation()"
          (mousedown)="$event.stopPropagation()"
        >
          <generic-dropdown
            iconOnly
            [label]="'courses.sectionCard.sectionActions' | t: { title: section().title }"
            align="right"
            [items]="sectionActionItems(section())"
            (itemSelect)="onSectionAction(section(), $event)"
          />
        </div>
      }
    </article>
  `,
  styles: `
    :host {
      display: block;
    }
    .section-heading,
    .section-meta {
      display: flex;
      align-items: center;
      gap: 0.75rem;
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
    .section-card {
      --section-accent: var(--tpi-primary);
      position: relative;
      border: 1px solid var(--tpi-border);
      border-left: 5px solid var(--section-accent);
      border-radius: 9px;
      background: var(--tpi-bg);
      overflow: visible;
    }
    .section-card:focus-within {
      z-index: 10;
    }
    .section-card.banner {
      background: linear-gradient(
        100deg,
        color-mix(in srgb, var(--section-accent) 10%, var(--tpi-bg)),
        var(--tpi-bg)
      );
    }
    .section-card.compact .section-summary,
    .section-card.compact .section-expanded {
      padding-block: 0.55rem;
    }
    .section-disclosure {
      min-width: 0;
    }
    .locked-node {
      background: var(--tpi-surface);
    }
    .locked-node .section-summary {
      cursor: default;
    }
    .locked-message {
      margin: 0.65rem 0 0;
      color: var(--tpi-text-secondary);
      font-size: 0.9rem;
    }
    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
    }
    .locked-subsections {
      margin: 0 1.1rem 1.1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .locked-subsections h4 {
      margin: 0 0 0.75rem;
    }
    .section-summary {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 0.7rem 3.75rem 0.7rem 0.9rem;
      cursor: pointer;
      list-style: none;
      user-select: none;
    }
    .section-summary:not(.has-menu) {
      padding-right: 0.9rem;
    }
    .section-summary.can-drag {
      cursor: grab;
    }
    .section-summary.can-drag:active {
      cursor: grabbing;
    }
    .section-summary::-webkit-details-marker {
      display: none;
    }
    .section-summary:focus-visible {
      outline: 2px solid var(--section-accent);
      outline-offset: -3px;
    }
    .drag-handle {
      display: grid;
      place-items: center;
      align-self: center;
      width: 1.1rem;
      height: 2rem;
      color: var(--tpi-text-secondary);
      opacity: 0.55;
      flex-shrink: 0;
    }
    .drag-handle svg {
      width: 16px;
      height: 16px;
      fill: currentcolor;
    }
    .section-summary.can-drag:hover .drag-handle {
      opacity: 1;
    }
    .section-summary-copy {
      min-width: 0;
      flex: 1;
    }
    .section-stats {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-shrink: 0;
      align-self: center;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
      white-space: nowrap;
    }
    .section-chevron {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: var(--tpi-text-secondary);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform 0.2s ease;
      flex-shrink: 0;
      font-size: 0.9rem;
      line-height: 1;
    }
    .section-disclosure[open] .section-chevron {
      transform: rotate(180deg);
    }
    .section-expanded {
      padding: 0.9rem 0.9rem 1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .section-index {
      color: var(--section-accent);
      font-size: 0.75rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding-top: 0.2rem;
      flex-shrink: 0;
    }
    .section-heading {
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .section-title {
      color: var(--tpi-text);
      font-size: var(--fs-h3);
      font-weight: 700;
      line-height: 1.25;
    }
    .section-description,
    .section-content {
      color: var(--tpi-text-secondary);
      line-height: 1.45;
    }
    .section-description {
      display: block;
      margin-top: 0.3rem;
      font-size: var(--fs-small);
    }
    .section-content {
      margin: 0;
      color: var(--tpi-text);
    }
    .section-content.plain-text {
      white-space: pre-wrap;
    }
    .section-meta {
      margin-top: 0.75rem;
      color: var(--tpi-text-secondary);
      font-size: 0.73rem;
    }
    .content-actions {
      display: flex;
      justify-content: center;
      margin-top: 1rem;
    }
    .subsections {
      display: grid;
      gap: 0.75rem;
      margin-top: 1.25rem;
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .subsections h4 {
      margin: 0;
      color: var(--tpi-text);
      font-size: 0.9rem;
    }
    .subsection-list {
      display: grid;
      gap: 0.75rem;
    }
    .section-menu-slot {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      z-index: 5;
    }
    @media (max-width: 560px) {
      .section-summary {
        gap: 0.5rem;
      }
      .section-index,
      .section-stats {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneralSectionCardComponent {
  readonly section = input.required<SectionResponse>();
  /** Zero-based position among the root sections, shown as "01", "02"... */
  readonly position = input.required<number>();
  readonly subsections = input<readonly SectionResponse[]>([]);
  readonly subsectionsByParent = input<(parentId: string) => readonly SectionResponse[]>(() => []);
  readonly canWrite = input(false);
  readonly studentView = input(false);
  /** The section or subsection whose completion request is in flight. */
  readonly completingSectionId = input<string | null>(null);
  /** Nodes identified by the backend as completion prerequisites. */
  readonly completionEligibleSectionIds = input<ReadonlySet<string>>(new Set<string>());
  /** Safe prerequisite references keyed by locked section id. */
  readonly blockedBy = input<Record<string, readonly SectionBlockedBy[]>>({});
  readonly blockedByMap = computed(
    () => new Map<string, readonly SectionBlockedBy[]>(Object.entries(this.blockedBy())),
  );
  /** Access summaries by section id; empty for roles that cannot see restrictions. */
  readonly restrictions = input<Record<string, readonly string[]>>({});
  /** Section being modified right now: its menu entries are disabled. */
  readonly mutatingId = input<string | null>(null);
  /** Indicates a drag & drop reorder interaction is actively taking place. */
  readonly isDragging = input(false);

  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDownTime = 0;
  private wasDragged = false;

  /** Emitted when an entry of a section (or subsection) menu is picked. */
  readonly action = output<SectionCardAction>();
  /** Student requested toggling the backend-persisted completion of this node. */
  readonly completionRequested = output<SectionResponse>();
  /** Manual toggle overrides by section id: preserved when reordering or refreshing. */
  private readonly userOverrides = signal<Record<string, boolean>>({});

  /** Roadmap editor of the section; missing while the section stays collapsed. */
  private readonly resources = viewChild(SectionResourcesContainerComponent);
  /** Set while the section must open before its unit rules can be shown. */
  private readonly pendingUnitRules = signal(false);

  constructor() {
    // The roadmap editor only exists once the section is expanded, so the rules are opened as
    // soon as the editor shows up on screen.
    effect(() => {
      if (!this.pendingUnitRules()) return;
      const resources = this.resources();
      if (!resources) return;
      untracked(() => {
        this.pendingUnitRules.set(false);
        resources.openUnitRules();
      });
    });
  }

  readonly sectionExpanded = linkedSignal({
    source: () => ({
      id: this.section().id,
      defaultExpanded: false,
      manual: this.userOverrides()[this.section().id],
    }),
    computation: source => {
      if (source.manual !== undefined) {
        return source.manual;
      }
      return source.defaultExpanded;
    },
  });

  isLocked(section: SectionResponse): boolean {
    return section.accessState === 'LOCKED';
  }

  /** Number of active activities of a unit, shown in its summary row. */
  activityCount(section: SectionResponse): number {
    return section.activeActivityCount ?? 0;
  }

  isCompletionPending(section: SectionResponse): boolean {
    return this.completingSectionId() === section.id;
  }

  canToggleCompletion(section: SectionResponse): boolean {
    return (
      this.studentView() &&
      !this.isLocked(section) &&
      section.isCompletionPrerequisite === true &&
      this.completionEligibleSectionIds().has(section.id)
    );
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

  onSummaryPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
    this.pointerDownTime = Date.now();
    this.wasDragged = false;
  }

  onSummaryPointerMove(event: PointerEvent): void {
    if (this.pointerDownTime > 0) {
      const dx = Math.abs(event.clientX - this.pointerDownX);
      const dy = Math.abs(event.clientY - this.pointerDownY);
      if (dx > 4 || dy > 4) {
        this.wasDragged = true;
      }
    }
  }

  onSummaryClick(event: MouseEvent): void {
    const moved = this.wasDragged;
    const dragging = this.isDragging();
    const heldDown = this.pointerDownTime > 0 && Date.now() - this.pointerDownTime > 250;

    this.pointerDownTime = 0;
    this.wasDragged = false;

    if (moved || dragging || heldDown) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  setSectionExpanded(event: Event): void {
    const open = (event.currentTarget as HTMLDetailsElement).open;
    this.userOverrides.update(map => ({ ...map, [this.section().id]: open }));
    this.sectionExpanded.set(open);
  }

  private readonly i18n = inject(I18nPort);

  restrictionsOf(section: SectionResponse): readonly string[] {
    return this.restrictions()[section.id] ?? [];
  }

  lockedMessage(section: SectionResponse): string {
    const prerequisites = this.blockedBy()[section.id] ?? section.blockedBy ?? [];
    if (prerequisites.length > 0) {
      return this.i18n.t('courses.sectionCard.lockedPrerequisites', {
        titles: prerequisites.map(prerequisite => prerequisite.title).join(', '),
      });
    }

    return this.restrictionsOf(section)[0] ?? this.i18n.t('courses.sectionCard.lockedUnavailable');
  }

  visibilityConfig(section: SectionResponse): VisibilityConfig {
    return visibilityConfig(section.isVisible);
  }

  contentActionItems(canAddSubsection: boolean): GenericMenuItem[] {
    this.i18n.lang();
    return buildContentActionItems(canAddSubsection, key => this.i18n.t(key), true);
  }

  /**
   * An entry of "+ Add content": a challenge opens the node dialog of the section's roadmap nodes,
   * right here; the rest is handled by the page.
   */
  onContentAction(
    section: SectionResponse,
    item: GenericMenuItem,
    resources: SectionResourcesContainerComponent,
  ): void {
    if (item.id === 'add-challenge') {
      resources.addChallenge();
      return;
    }
    this.action.emit({ section, item });
  }

  /**
   * An entry of the section menu. The unit rules live in the roadmap editor of the section, which
   * only exists while it is expanded, so the section opens first and the rules follow it; every
   * other entry is the page's business.
   */
  onSectionAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'unit-rules') {
      this.userOverrides.update(map => ({ ...map, [section.id]: true }));
      this.pendingUnitRules.set(true);
      return;
    }
    this.action.emit({ section, item });
  }

  sectionActionItems(section: SectionResponse): GenericMenuItem[] {
    this.i18n.lang();
    const disabled = this.mutatingId() === section.id;
    return [
      { id: 'view', label: this.i18n.t('courses.sectionCard.menu.view'), disabled },
      { id: 'settings', label: this.i18n.t('courses.sectionCard.menu.settings'), disabled },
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
}
