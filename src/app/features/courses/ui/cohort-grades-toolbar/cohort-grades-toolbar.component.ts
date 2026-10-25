import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericMenuItem,
  GenericPopover,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Gradebook toolbar, laid out like the participants one: search, a "Filtros" popover (group and challenge),
 * the corrections action, searchable submissions dropdown, export button and the cards/list toggle on the first row.
 */
@Component({
  selector: 'app-cohort-grades-toolbar',
  standalone: true,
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
                <div class="challenge-filter-box">
                  <span class="filter-field-label">
                    {{ 'courses.grades.toolbar.challenge' | t }}
                  </span>
                  <generic-search-field
                    [value]="challengeFilterSearch()"
                    (valueChange)="challengeFilterSearch.set($event)"
                    [label]="'courses.grades.toolbar.searchChallenge' | t"
                    [placeholder]="'courses.grades.toolbar.searchChallengePlaceholder' | t"
                  />
                  <div class="searchable-options-list challenge-filter-list" role="listbox">
                    @for (option of filteredChallengeOptions(); track option.value) {
                      <button
                        type="button"
                        role="option"
                        class="searchable-option-item"
                        [class.is-selected]="challengeId() === option.value"
                        [attr.aria-selected]="challengeId() === option.value"
                        (click)="onSelectChallengeFilter(option.value)"
                      >
                        {{ option.label }}
                      </button>
                    } @empty {
                      <p class="searchable-empty">
                        {{ 'courses.grades.toolbar.noChallengesFound' | t }}
                      </p>
                    }
                  </div>
                </div>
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
          @if (correctionsLink(); as link) {
            <a genericButton variant="ghost" size="sm" class="button-content" [routerLink]="link">
              <generic-icon name="edit" [size]="14" label="" />
              {{ 'courses.grades.toolbar.corrections' | t }}
            </a>
          }
          @if (submissionItems().length) {
            <generic-popover
              [(open)]="submissionsOpen"
              [triggerLabel]="'courses.grades.toolbar.submissions' | t"
              [panelLabel]="'courses.grades.toolbar.submissions' | t"
              placement="bottom"
              alignment="end"
              [width]="320"
            >
              <button
                popoverTrigger
                type="button"
                genericButton
                variant="ghost"
                size="sm"
                class="button-content dropdown-trigger-btn"
                [attr.aria-expanded]="submissionsOpen()"
              >
                <generic-icon name="scroll" [size]="14" label="" />
                {{ 'courses.grades.toolbar.submissions' | t }}
                <svg class="dropdown-chev" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              <div class="searchable-dropdown-panel" role="menu">
                <div class="searchable-input-wrapper">
                  <generic-search-field
                    [value]="submissionsSearch()"
                    (valueChange)="submissionsSearch.set($event)"
                    [label]="'courses.grades.toolbar.searchChallenge' | t"
                    [placeholder]="'courses.grades.toolbar.searchChallengePlaceholder' | t"
                  />
                </div>
                <div class="searchable-options-list">
                  @for (item of filteredSubmissionItems(); track item.id) {
                    <button
                      type="button"
                      role="menuitem"
                      class="searchable-option-item"
                      (click)="onSelectSubmission(item.id)"
                    >
                      {{ item.label }}
                    </button>
                  } @empty {
                    <p class="searchable-empty">
                      {{ 'courses.grades.toolbar.noChallengesFound' | t }}
                    </p>
                  }
                </div>
              </div>
            </generic-popover>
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
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesToolbarComponent {
  private readonly i18n = inject(I18nPort);

  /** Group options, the first one meaning "every group"; hidden when the cohort has no groups. */
  readonly groupOptions = input.required<GenericSelectOption[]>();
  /** Challenge options, the first one meaning "every challenge"; hidden when there are no challenges. */
  readonly challengeOptions = input.required<GenericSelectOption[]>();
  /** Link to the manual correction queue; null hides it (only professors may correct). */
  readonly correctionsLink = input<string | null>(null);
  /** One entry per challenge, to open its submission tracking; empty hides the menu. */
  readonly submissionItems = input<GenericMenuItem[]>([]);
  /** False when the filters leave no student, so there is nothing to export. */
  readonly canExport = input(true);

  readonly search = model('');
  /** Selected group id, `''` for every group. */
  readonly groupId = model('');
  /** Selected challenge id, `''` for every challenge. */
  readonly challengeId = model('');
  readonly viewMode = model<ViewMode>('list');

  /** The CSV of the students the filters leave was requested. */
  readonly exportRequested = output();
  /** The submission tracking of a challenge was requested; emits the challenge id. */
  readonly submissionsRequested = output<string>();
  /** The challenge filter changed. */
  readonly challengeChange = output<string>();

  /** Whether the filters panel popover is open. */
  readonly filtersOpen = signal(false);

  /** Search text for challenge filter inside Filtros panel. */
  readonly challengeFilterSearch = signal('');

  readonly filteredChallengeOptions = computed(() => {
    const q = this.challengeFilterSearch().trim().toLowerCase();
    const options = this.challengeOptions();
    if (!q) return options;
    return options.filter(option => option.label.toLowerCase().includes(q) || option.value === '');
  });

  /** Whether the submissions dropdown popover is open. */
  readonly submissionsOpen = signal(false);

  /** Search text for submissions dropdown. */
  readonly submissionsSearch = signal('');

  readonly filteredSubmissionItems = computed(() => {
    const q = this.submissionsSearch().trim().toLowerCase();
    const items = this.submissionItems();
    if (!q) return items;
    return items.filter(item => item.label.toLowerCase().includes(q));
  });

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
    this.challengeId.set(value);
    this.challengeChange.emit(value);
  }

  onSelectSubmission(id: string): void {
    this.submissionsOpen.set(false);
    this.submissionsSearch.set('');
    this.submissionsRequested.emit(id);
  }

  clearFilters(): void {
    this.groupId.set('');
    this.challengeId.set('');
    this.challengeFilterSearch.set('');
    this.challengeChange.emit('');
  }
}
