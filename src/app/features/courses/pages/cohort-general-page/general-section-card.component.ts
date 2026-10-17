import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import {
  GenericBadge,
  GenericButton,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import {
  SectionBlockedBy,
  SectionDisplayStyle,
  SectionResponse,
  VisibilityConfig,
  visibilityConfig,
} from '../../data-access/section.models';
import { contentActionItems as buildContentActionItems } from '../../ui/section-content-actions/section-content-actions';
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
    GenericButton,
    GenericDropdown,
    GenericIcon,
    NgTemplateOutlet,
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
                  <article class="subsection-card" [class.locked-node]="isLocked(subsection)">
                    <div class="subsection-heading">
                      <h5>{{ subsection.title }}</h5>
                      @if (isLocked(subsection)) {
                        <generic-badge tone="neutral" size="sm">
                          <span class="badge-content">
                            <generic-icon name="lock" [size]="14" />
                            {{ 'courses.sectionCard.locked' | t }}
                          </span>
                        </generic-badge>
                      }
                    </div>
                    @if (subsection.description) {
                      <p>{{ subsection.description }}</p>
                    }
                    @if (isLocked(subsection)) {
                      <p class="locked-message">{{ lockedMessage(subsection) }}</p>
                    } @else {
                      <app-section-resources-container
                        [courseCohortId]="subsection.courseCohortId"
                        [courseSectionId]="subsection.id"
                        [editNodes]="canWrite()"
                        [sectionTitle]="subsection.title"
                        [showCompletion]="canToggleCompletion(subsection)"
                        [completionLabel]="completionLabel(subsection)"
                        [completionDescription]="completionDescription(subsection)"
                        [completionChecked]="subsection.isCompleted ?? false"
                        [completionDisabled]="isCompletionPending(subsection)"
                        (completionRequested)="completionRequested.emit(subsection)"
                      />
                    }
                  </article>
                }
              </div>
            </section>
          }
        </div>
      } @else {
        <details
          class="section-disclosure"
          [open]="sectionExpanded()"
          (toggle)="setSectionExpanded($event)"
        >
          <summary class="section-summary">
            <span class="section-index" aria-hidden="true">
              {{ (position() + 1).toString().padStart(2, '0') }}
            </span>
            <div class="section-summary-copy">
              <span class="section-heading">
                <span class="section-title">{{ section().title }}</span>
                <generic-badge [tone]="visibilityConfig(section()).tone" size="sm">
                  {{ visibilityConfig(section()).label | t }}
                </generic-badge>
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
            <span class="section-chevron" aria-hidden="true">⌄</span>
          </summary>

          <div class="section-expanded">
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
                    <generic-button
                      variant="secondary"
                      size="sm"
                      (click)="addSubsection(section())"
                    >
                      + {{ 'courses.general.newSubsection' | t }}
                    </generic-button>
                  </div>
                }
              }
              <div class="section-meta">
                @if (section().settings.presentation.showActivityCount) {
                  <span>
                    {{
                      'courses.sectionCard.activities' | t: { count: section().activeActivityCount }
                    }}
                  </span>
                }
                <span>
                  {{
                    'courses.sectionCard.format'
                      | t
                        : { style: displayStyleLabel(section().settings.presentation.displayStyle) }
                  }}
                </span>
                <span>
                  {{
                    section().settings.navigation.openMode === 'INLINE'
                      ? ('courses.sectionCard.inline' | t)
                      : ('courses.sectionCard.separatePage' | t)
                  }}
                </span>
                @if (section().settings.studentExperience.showProgress) {
                  <span>{{ 'courses.sectionCard.progressVisible' | t }}</span>
                }
                @if (section().settings.studentExperience.showCompletion) {
                  <span>{{ 'courses.sectionCard.completionVisible' | t }}</span>
                }
              </div>
              @if (rootSubsections().length > 0) {
                <section
                  class="subsections"
                  [attr.aria-label]="
                    'courses.sectionCard.subsectionsAria' | t: { title: section().title }
                  "
                >
                  <h4>{{ 'courses.sectionCard.subsections' | t }}</h4>
                  <div class="subsection-list">
                    @for (subsection of rootSubsections(); track subsection.id) {
                      <ng-container
                        [ngTemplateOutlet]="subsectionCardTpl"
                        [ngTemplateOutletContext]="{ $implicit: subsection }"
                      />
                    }
                  </div>
                </section>
              }
            </div>
          </div>
        </details>
      }
      @if (canWrite()) {
        <div class="section-menu-slot">
          <generic-dropdown
            label="•••"
            align="right"
            [items]="sectionActionItems(section())"
            (itemSelect)="action.emit({ section: section(), item: $event })"
          >
            <span class="sr-only">
              {{ 'courses.sectionCard.sectionActions' | t: { title: section().title } }}
            </span>
          </generic-dropdown>
        </div>
      }
    </article>

    <ng-template #subsectionCardTpl let-subsection>
      <article
        class="subsection-card"
        [class.locked-node]="studentView() && isLocked(subsection)"
        [class]="'depth-' + depthOf(subsection)"
      >
        <header class="subsection-header">
          <span class="subsection-icon" aria-hidden="true">
            <generic-icon name="book" [size]="18" />
          </span>
          <div class="subsection-copy">
            <div class="subsection-heading">
              <h5>{{ subsection.title }}</h5>
              @if (studentView() && isLocked(subsection)) {
                <generic-badge tone="neutral" size="sm">
                  <span class="badge-content">
                    <generic-icon name="lock" [size]="14" />
                    {{ 'courses.sectionCard.locked' | t }}
                  </span>
                </generic-badge>
              } @else {
                <generic-badge [tone]="visibilityConfig(subsection).tone" size="sm">
                  {{ visibilityConfig(subsection).label | t }}
                </generic-badge>
              }
            </div>
            @if (subsection.description) {
              <div [innerHTML]="subsection.description"></div>
            }
            @if (restrictionsOf(subsection).length > 0) {
              <section
                class="section-restrictions"
                [attr.aria-label]="
                  'courses.sectionCard.restrictionsAria' | t: { title: subsection.title }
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
                  @for (summary of restrictionsOf(subsection); track summary) {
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
            @if (studentView() && isLocked(subsection)) {
              <p class="locked-message">{{ lockedMessage(subsection) }}</p>
            }
          </div>
          @if (canWrite()) {
            <generic-dropdown
              label="•••"
              align="right"
              [items]="sectionActionItems(subsection)"
              (itemSelect)="action.emit({ section: subsection, item: $event })"
            >
              <span class="sr-only">
                {{ 'courses.sectionCard.subsectionActions' | t: { title: subsection.title } }}
              </span>
            </generic-dropdown>
          }
        </header>
        @if (!studentView() || !isLocked(subsection)) {
          <app-section-resources-container
            #subsectionResources
            [courseCohortId]="subsection.courseCohortId"
            [courseSectionId]="subsection.id"
            [editNodes]="canWrite()"
            [sectionTitle]="subsection.title"
            [showCompletion]="canToggleCompletion(subsection)"
            [completionLabel]="completionLabel(subsection)"
            [completionDescription]="completionDescription(subsection)"
            [completionChecked]="subsection.isCompleted ?? false"
            [completionDisabled]="isCompletionPending(subsection)"
            (completionRequested)="completionRequested.emit(subsection)"
          />
          @if (canWrite()) {
            <div class="content-actions subsection-actions">
              <generic-dropdown
                [label]="'courses.contentActions.add' | t"
                [items]="contentActionItems(canAddSubsection(subsection))"
                (itemSelect)="onContentAction(subsection, $event, subsectionResources)"
              />
              @if (canAddSubsection(subsection)) {
                <generic-button variant="secondary" size="sm" (click)="addSubsection(subsection)">
                  + {{ 'courses.general.newSubsection' | t }}
                </generic-button>
              }
            </div>
          }
        }
        @let nestedChildren = childrenOf(subsection.id);
        @if (nestedChildren.length > 0) {
          <div class="nested-subsections" [class]="'depth-' + depthOf(subsection)">
            @for (child of nestedChildren; track child.id) {
              <ng-container
                [ngTemplateOutlet]="subsectionCardTpl"
                [ngTemplateOutletContext]="{ $implicit: child }"
              />
            }
          </div>
        }
      </article>
    </ng-template>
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
      --section-accent: var(--tpi-secondary);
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
      padding-block: 0.8rem;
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
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 1rem;
      padding: 1.1rem 5.75rem 1.1rem 1.1rem;
      cursor: pointer;
      list-style: none;
    }
    .section-summary::-webkit-details-marker {
      display: none;
    }
    .section-summary:focus-visible {
      outline: 2px solid var(--section-accent);
      outline-offset: -3px;
    }
    .section-summary-copy {
      min-width: 0;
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
      margin-top: 0.35rem;
    }
    .section-disclosure[open] .section-chevron {
      transform: rotate(180deg);
    }
    .section-expanded {
      padding: 1rem 1.1rem 1.1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .section-index {
      color: var(--section-accent);
      font-size: 0.78rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding-top: 0.2rem;
    }
    .section-heading {
      flex-wrap: wrap;
    }
    .section-title {
      color: var(--tpi-text);
      font-size: clamp(1.35rem, 1.2rem + 0.45vw, 1.6rem);
      font-weight: 700;
      line-height: 1.2;
    }
    .section-description,
    .section-content {
      color: var(--tpi-text-secondary);
      line-height: 1.45;
    }
    .section-description {
      display: block;
      margin-top: 0.45rem;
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
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      margin-top: 1rem;
    }
    .nested-subsections {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-top: 0.75rem;
      padding-left: 1.25rem;
      border-left: 2px solid var(--tpi-border);
    }
    .nested-subsections.depth-2 {
      border-left-color: var(--tpi-primary);
    }
    .nested-subsections.depth-3 {
      border-left-color: var(--tpi-secondary);
    }
    .nested-subsections.depth-4 {
      border-left-color: var(--tpi-success);
    }
    .nested-subsections.depth-5 {
      border-left-color: var(--tpi-warning);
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
    .subsection-card {
      display: grid;
      gap: 0.75rem;
      padding: 0.9rem;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
    }
    .subsection-header {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 0.75rem;
    }
    .subsection-icon {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border-radius: 6px;
      color: var(--section-accent);
      background: color-mix(in srgb, var(--section-accent) 12%, transparent);
    }
    .subsection-copy {
      min-width: 0;
    }
    .subsection-heading {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .subsection-heading h5,
    .subsection-copy p {
      margin: 0;
    }
    .subsection-heading h5 {
      color: var(--tpi-text);
      font-size: 1.3rem;
      line-height: 1.25;
    }
    .subsection-copy p {
      margin-top: 0.25rem;
      color: var(--tpi-text-secondary);
      line-height: 1.45;
    }
    .subsection-actions {
      justify-content: flex-start;
      margin-top: 0;
    }
    .section-menu-slot {
      position: absolute;
      top: 0.7rem;
      right: 0.7rem;
      z-index: 5;
    }
    @media (max-width: 560px) {
      .section-summary {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .section-index {
        display: none;
      }
      .subsection-header {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .subsection-header > generic-dropdown {
        grid-column: 1 / -1;
        justify-self: end;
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
  readonly allSections = input<readonly SectionResponse[]>([]);

  private readonly sectionsList = computed<readonly SectionResponse[]>(() => {
    const passed = this.allSections();
    if (passed.length > 0) return passed;
    return [this.section(), ...this.subsections()];
  });

  readonly rootSubsections = computed<readonly SectionResponse[]>(() => {
    const direct = this.childrenOf(this.section().id);
    if (direct.length > 0) return direct;
    return this.subsections();
  });

  depthOf(section: SectionResponse): number {
    const sectionsById = new Map(this.sectionsList().map(s => [s.id, s]));
    let depth = 1;
    let curr = section;
    const visited = new Set<string>([curr.id]);
    while (curr.parentSectionId && depth < 10) {
      const parent = sectionsById.get(curr.parentSectionId);
      if (!parent || visited.has(parent.id)) break;
      visited.add(parent.id);
      curr = parent;
      depth++;
    }
    return depth;
  }

  childrenOf(parentId: string): readonly SectionResponse[] {
    return this.sectionsList()
      .filter(s => s.parentSectionId === parentId)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }

  canAddSubsection(section: SectionResponse): boolean {
    return this.canWrite() && this.depthOf(section) <= 5;
  }

  addSubsection(section: SectionResponse): void {
    this.action.emit({ section, item: { id: 'add-subsection', label: '' } });
  }

  readonly canWrite = input(false);
  readonly studentView = input(false);
  /** The section or subsection whose completion request is in flight. */
  readonly completingSectionId = input<string | null>(null);
  /** Nodes identified by the backend as completion prerequisites. */
  readonly completionEligibleSectionIds = input<ReadonlySet<string>>(new Set<string>());
  /** Safe prerequisite references keyed by locked section id. */
  readonly blockedBy = input<Record<string, readonly SectionBlockedBy[]>>({});
  /** Access summaries by section id; empty for roles that cannot see restrictions. */
  readonly restrictions = input<Record<string, readonly string[]>>({});
  /** Section being modified right now: its menu entries are disabled. */
  readonly mutatingId = input<string | null>(null);

  /** Emitted when an entry of a section (or subsection) menu is picked. */
  readonly action = output<SectionCardAction>();
  /** Student requested toggling the backend-persisted completion of this node. */
  readonly completionRequested = output<SectionResponse>();
  readonly sectionExpanded = linkedSignal(
    () => !this.section().settings.presentation.collapsedByDefault,
  );

  isLocked(section: SectionResponse): boolean {
    return section.accessState === 'LOCKED';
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

  setSectionExpanded(event: Event): void {
    this.sectionExpanded.set((event.currentTarget as HTMLDetailsElement).open);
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

  displayStyleLabel(style: SectionDisplayStyle): string {
    return this.i18n.t(`courses.sectionCard.styles.${style}`);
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

  sectionActionItems(section: SectionResponse): GenericMenuItem[] {
    this.i18n.lang();
    const disabled = this.mutatingId() === section.id;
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
}
