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
                    (valueChange)="onChallengeSearchChange($event)"
                    (keydown)="onChallengeSearchKeydown($event)"
                    [label]="'courses.grades.toolbar.searchChallenge' | t"
                    [placeholder]="'courses.grades.toolbar.searchChallengePlaceholder' | t"
                    role="combobox"
                    aria-autocomplete="list"
                    [attr.aria-expanded]="true"
                    [attr.aria-controls]="'challenge-filter-list'"
                    [attr.aria-activedescendant]="activeChallengeFilterOptionId()"
                  />
                  <div
                    id="challenge-filter-list"
                    class="searchable-options-list challenge-filter-list"
                    role="listbox"
                    [attr.aria-label]="'courses.grades.toolbar.challenge' | t"
                  >
                    @for (
                      option of filteredChallengeOptions();
                      track option.value;
                      let i = $index
                    ) {
                      <!-- ui-kit#162: searchable filter listbox gap in UI kit -->
                      <button
                        type="button"
                        genericButton
                        variant="ghost"
                        role="option"
                        class="searchable-option-item"
                        [id]="'challenge-filter-opt-' + i"
                        [class.is-selected]="challengeId() === option.value"
                        [class.is-active]="i === activeChallengeFilterIndex()"
                        [attr.aria-selected]="challengeId() === option.value"
                        (click)="onSelectChallengeFilter(option.value)"
                        (mouseenter)="activeChallengeFilterIndex.set(i)"
                        (keydown)="onChallengeOptionKeydown($event, option.value)"
                      >
                        {{ option.label }}
                      </button>
                    } @empty {
                      <p class="searchable-empty" role="status">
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

              <div
                class="searchable-dropdown-panel"
                role="region"
                [attr.aria-label]="'courses.grades.toolbar.submissions' | t"
              >
                <div class="searchable-input-wrapper">
                  <generic-search-field
                    [value]="submissionsSearch()"
                    (valueChange)="onSubmissionsSearchChange($event)"
                    (keydown)="onSubmissionsSearchKeydown($event)"
                    [label]="'courses.grades.toolbar.searchChallenge' | t"
                    [placeholder]="'courses.grades.toolbar.searchChallengePlaceholder' | t"
                    role="combobox"
                    aria-autocomplete="list"
                    [attr.aria-expanded]="submissionsOpen()"
                    [attr.aria-controls]="'submissions-challenge-list'"
                    [attr.aria-activedescendant]="activeSubmissionOptionId()"
                  />
                </div>
                <div
                  id="submissions-challenge-list"
                  class="searchable-options-list"
                  role="listbox"
                  [attr.aria-label]="'courses.grades.toolbar.submissions' | t"
                >
                  @for (item of filteredSubmissionItems(); track item.id; let i = $index) {
                    <!-- ui-kit#162: searchable dropdown listbox gap in UI kit -->
                    <button
                      type="button"
                      genericButton
                      variant="ghost"
                      role="option"
                      class="searchable-option-item"
                      [id]="'submission-opt-' + i"
                      [class.is-active]="i === activeSubmissionIndex()"
                      [attr.aria-selected]="i === activeSubmissionIndex()"
                      (click)="onSelectSubmission(item.id)"
                      (mouseenter)="activeSubmissionIndex.set(i)"
                      (keydown)="onOptionKeydown($event, item.id)"
                    >
                      {{ item.label }}
                    </button>
                  } @empty {
                    <p class="searchable-empty" role="status">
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

  /** Index of keyboard-highlighted challenge filter option. */
  readonly activeChallengeFilterIndex = signal(0);

  readonly filteredChallengeOptions = computed(() => {
    const q = this.challengeFilterSearch().trim().toLowerCase();
    const options = this.challengeOptions();
    if (!q) return options;
    return options.filter(option => option.label.toLowerCase().includes(q) || option.value === '');
  });

  readonly activeChallengeFilterOptionId = computed(() => {
    const options = this.filteredChallengeOptions();
    const idx = this.activeChallengeFilterIndex();
    return options.length > 0 && idx >= 0 && idx < options.length
      ? `challenge-filter-opt-${idx}`
      : null;
  });

  /** Whether the submissions dropdown popover is open. */
  readonly submissionsOpen = signal(false);

  /** Search text for submissions dropdown. */
  readonly submissionsSearch = signal('');

  /** Index of keyboard-highlighted submission item in the dropdown. */
  readonly activeSubmissionIndex = signal(0);

  readonly filteredSubmissionItems = computed(() => {
    const q = this.submissionsSearch().trim().toLowerCase();
    const items = this.submissionItems();
    if (!q) return items;
    return items.filter(item => item.label.toLowerCase().includes(q));
  });

  readonly activeSubmissionOptionId = computed(() => {
    const items = this.filteredSubmissionItems();
    const idx = this.activeSubmissionIndex();
    return items.length > 0 && idx >= 0 && idx < items.length ? `submission-opt-${idx}` : null;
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

  onSubmissionsSearchChange(query: string): void {
    this.submissionsSearch.set(query);
    this.activeSubmissionIndex.set(0);
  }

  onSubmissionsSearchKeydown(event: KeyboardEvent): void {
    const items = this.filteredSubmissionItems();
    if (items.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeSubmissionIndex.update(i => (i + 1) % items.length);
      this.scrollActiveOptionIntoView();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeSubmissionIndex.update(i => (i - 1 + items.length) % items.length);
      this.scrollActiveOptionIntoView();
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.activeSubmissionIndex.set(0);
      this.scrollActiveOptionIntoView();
    } else if (event.key === 'End') {
      event.preventDefault();
      this.activeSubmissionIndex.set(items.length - 1);
      this.scrollActiveOptionIntoView();
    } else if (event.key === 'Enter') {
      const activeItem = items[this.activeSubmissionIndex()];
      if (activeItem) {
        event.preventDefault();
        this.onSelectSubmission(activeItem.id);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.submissionsOpen.set(false);
    }
  }

  onOptionKeydown(event: KeyboardEvent, itemId: string): void {
    const items = this.filteredSubmissionItems();
    if (items.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = (this.activeSubmissionIndex() + 1) % items.length;
      this.activeSubmissionIndex.set(next);
      this.focusOption(next);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = (this.activeSubmissionIndex() - 1 + items.length) % items.length;
      this.activeSubmissionIndex.set(prev);
      this.focusOption(prev);
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.activeSubmissionIndex.set(0);
      this.focusOption(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      const last = items.length - 1;
      this.activeSubmissionIndex.set(last);
      this.focusOption(last);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.onSelectSubmission(itemId);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.submissionsOpen.set(false);
    }
  }

  private focusOption(index: number): void {
    const el = document.getElementById(`submission-opt-${index}`);
    el?.focus();
    el?.scrollIntoView({ block: 'nearest' });
  }

  private scrollActiveOptionIntoView(): void {
    const idx = this.activeSubmissionIndex();
    const el = document.getElementById(`submission-opt-${idx}`);
    el?.scrollIntoView({ block: 'nearest' });
  }

  onSelectSubmission(id: string): void {
    this.submissionsOpen.set(false);
    this.submissionsSearch.set('');
    this.submissionsRequested.emit(id);
  }

  onChallengeSearchChange(query: string): void {
    this.challengeFilterSearch.set(query);
    this.activeChallengeFilterIndex.set(0);
  }

  onChallengeSearchKeydown(event: KeyboardEvent): void {
    const options = this.filteredChallengeOptions();
    if (options.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeChallengeFilterIndex.update(i => (i + 1) % options.length);
      this.scrollActiveChallengeFilterIntoView();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeChallengeFilterIndex.update(i => (i - 1 + options.length) % options.length);
      this.scrollActiveChallengeFilterIntoView();
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.activeChallengeFilterIndex.set(0);
      this.scrollActiveChallengeFilterIntoView();
    } else if (event.key === 'End') {
      event.preventDefault();
      this.activeChallengeFilterIndex.set(options.length - 1);
      this.scrollActiveChallengeFilterIntoView();
    } else if (event.key === 'Enter') {
      const activeOption = options[this.activeChallengeFilterIndex()];
      if (activeOption) {
        event.preventDefault();
        this.onSelectChallengeFilter(activeOption.value);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.filtersOpen.set(false);
    }
  }

  onChallengeOptionKeydown(event: KeyboardEvent, value: string): void {
    const options = this.filteredChallengeOptions();
    if (options.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = (this.activeChallengeFilterIndex() + 1) % options.length;
      this.activeChallengeFilterIndex.set(next);
      this.focusChallengeOption(next);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = (this.activeChallengeFilterIndex() - 1 + options.length) % options.length;
      this.activeChallengeFilterIndex.set(prev);
      this.focusChallengeOption(prev);
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.activeChallengeFilterIndex.set(0);
      this.focusChallengeOption(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      const last = options.length - 1;
      this.activeChallengeFilterIndex.set(last);
      this.focusChallengeOption(last);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.onSelectChallengeFilter(value);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.filtersOpen.set(false);
    }
  }

  private focusChallengeOption(index: number): void {
    const el = document.getElementById(`challenge-filter-opt-${index}`);
    el?.focus();
    el?.scrollIntoView({ block: 'nearest' });
  }

  private scrollActiveChallengeFilterIntoView(): void {
    const idx = this.activeChallengeFilterIndex();
    const el = document.getElementById(`challenge-filter-opt-${idx}`);
    el?.scrollIntoView({ block: 'nearest' });
  }

  onSelectChallengeFilter(value: string): void {
    this.challengeId.set(value);
    this.challengeChange.emit(value);
  }

  clearFilters(): void {
    this.groupId.set('');
    this.challengeId.set('');
    this.challengeFilterSearch.set('');
    this.challengeChange.emit('');
  }
}
