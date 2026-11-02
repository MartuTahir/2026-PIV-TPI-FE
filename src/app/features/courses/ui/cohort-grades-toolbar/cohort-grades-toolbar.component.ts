import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericPopover,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { SearchableSelectComponent } from '../../../../shared/ui/searchable-select/searchable-select.component';

/**
 * Gradebook toolbar, laid out like the participants one: search, a "Filtros" popover (group and challenge),
 * the corrections action, searchable submissions dropdown, export button and the cards/list toggle on the first row.
 */
@Component({
  selector: 'app-cohort-grades-toolbar',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericPopover,
    RouterLink,
    GenericSearchField,
    GenericSelect,
    GenericViewToggle,
    SearchableSelectComponent,
    TPipe,
  ],
  template: `
    <section class="toolbar" [attr.aria-label]="'courses.grades.toolbar.label' | t">
      <div class="primary-row">
        <generic-search-field
          class="search"
          [(value)]="search"
          [label]="'courses.grades.toolbar.searchLabel' | t"
          [placeholder]="'courses.grades.toolbar.searchPlaceholder' | t"
          [clearLabel]="'courses.grades.toolbar.clearSearch' | t"
        />

        @if (groupOptions().length > 1 || challengeOptions().length > 1) {
          <generic-popover
            [(open)]="filtersOpen"
            [triggerLabel]="filtersButtonLabel()"
            [panelLabel]="'courses.grades.toolbar.filtersTitle' | t"
            placement="bottom"
            alignment="start"
            [width]="340"
          >
            <span popoverTrigger class="filters-trigger">
              <generic-icon name="sliders" [size]="14" label="" />
              {{ 'courses.grades.toolbar.filtersButton' | t }}
              @if (activeFiltersCount() > 0) {
                <generic-badge tone="primary" size="sm">{{ activeFiltersCount() }}</generic-badge>
              }
            </span>

            <div
              class="filters-panel filters"
              role="group"
              [attr.aria-label]="'courses.grades.toolbar.filters' | t"
            >
              @if (groupOptions().length > 1) {
                <generic-select
                  [(value)]="groupId"
                  [label]="'courses.grades.toolbar.group' | t"
                  [options]="groupOptions()"
                />
              }
              @if (challengeOptions().length > 1) {
                <app-searchable-select
                  class="challenge-searchable"
                  [label]="'courses.grades.toolbar.challenge' | t"
                  [placeholder]="'courses.grades.toolbar.allChallenges' | t"
                  [options]="challengeOptions()"
                  [value]="challengeId()"
                  (valueChange)="onSelectChallengeFilter($event)"
                />
              }
              <div class="filters-actions">
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="activeFiltersCount() === 0"
                  (click)="clearFilters()"
                >
                  {{ 'courses.grades.states.clearFilters' | t }}
                </generic-button>
                <generic-button variant="secondary" size="sm" (click)="filtersOpen.set(false)">
                  {{ 'courses.grades.toolbar.filtersDone' | t }}
                </generic-button>
              </div>
            </div>
          </generic-popover>
        }

        <div class="actions">
          @if (reviewQueueLink(); as link) {
            <a
              genericButton
              variant="gold"
              size="sm"
              class="button-content"
              [routerLink]="link"
              [queryParams]="challengeId() ? { challengeId: challengeId() } : null"
            >
              <generic-icon name="alert" [size]="14" label="" />
              {{ 'courses.grades.toolbar.reviewQueue' | t }}
            </a>
          }
          @if (recalculationLink(); as link) {
            <a
              genericButton
              variant="secondary"
              size="sm"
              class="button-content"
              [routerLink]="link"
            >
              <generic-icon name="calculator" [size]="14" label="" />
              {{ 'courses.grades.toolbar.recalculate' | t }}
            </a>
          }
          @if (correctionsLink(); as link) {
            <a genericButton variant="ghost" size="sm" class="button-content" [routerLink]="link">
              <generic-icon name="edit" [size]="14" label="" />
              {{ 'courses.grades.toolbar.corrections' | t }}
            </a>
          }
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="!canExport()"
            (click)="exportRequested.emit()"
          >
            <span class="button-content">
              <generic-icon name="folder" [size]="14" label="" />
              {{ 'courses.grades.export.button' | t }}
            </span>
          </generic-button>
          <generic-view-toggle
            size="control"
            [(mode)]="viewMode"
            [groupLabel]="'courses.grades.toolbar.viewGroup' | t"
            [cardsLabel]="'courses.grades.toolbar.cards' | t"
            [cardsTitle]="'courses.grades.toolbar.cardsTitle' | t"
            [listLabel]="'courses.grades.toolbar.list' | t"
            [listTitle]="'courses.grades.toolbar.listTitle' | t"
          />
        </div>
      </div>
    </section>
  `,
  styleUrl: './cohort-grades-toolbar.component.css',
})
export class CohortGradesToolbarComponent {
  private readonly i18n = inject(I18nPort);

  /** Group options, the first one meaning "every group"; hidden when the cohort has no groups. */
  readonly groupOptions = input.required<GenericSelectOption[]>();
  /** Challenge options, the first one meaning "every challenge"; hidden when there are no challenges. */
  readonly challengeOptions = input.required<GenericSelectOption[]>();
  /** Link to the submissions to review of the course; null hides it (only who may read attempt evidence). */
  readonly reviewQueueLink = input<string | null>(null);
  /** Link to recalculate the grades of the challenge the toolbar filters; null hides it. */
  readonly recalculationLink = input<string | null>(null);
  /** Link to the manual correction queue; null hides it (only professors may correct). */
  readonly correctionsLink = input<string | null>(null);
  /** False when the filters leave no student, so there is nothing to export. */
  readonly canExport = input(true);

  readonly search = model('');
  /** Selected group id, `''` for every group. */
  readonly groupId = model('');
  /** Selected challenge id, `''` for every challenge. The page owns it: every change is emitted. */
  readonly challengeId = input('');
  readonly viewMode = model<ViewMode>('list');

  /** The CSV of the students the filters leave was requested. */
  readonly exportRequested = output();
  /** The challenge filter changed. */
  readonly challengeChange = output<string>();

  /** Whether the filters panel popover is open. */
  readonly filtersOpen = signal(false);

  readonly activeFiltersCount = computed(() => {
    let count = 0;
    if (this.groupId()) count++;
    if (this.challengeId()) count++;
    return count;
  });

  readonly filtersButtonLabel = computed(() => {
    this.i18n.lang();
    const count = this.activeFiltersCount();
    return count > 0
      ? this.i18n.t('courses.grades.toolbar.filtersButtonActive', { count })
      : this.i18n.t('courses.grades.toolbar.filtersButton');
  });

  onSelectChallengeFilter(value: string): void {
    // The page owns the filter and writes it back, so the change only has to reach it.
    this.challengeChange.emit(value);
  }

  clearFilters(): void {
    this.groupId.set('');
    this.challengeChange.emit('');
  }
}
