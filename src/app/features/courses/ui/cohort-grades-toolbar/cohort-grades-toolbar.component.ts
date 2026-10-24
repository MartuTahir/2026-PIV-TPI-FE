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
  GenericDropdown,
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

/** A filter that is on, shown as a removable chip under the toolbar. */
interface ActiveFilter {
  readonly key: 'group' | 'status' | 'section';
  readonly label: string;
}

/** Prefix of the "Más acciones" entries that open the submissions of a challenge. */
const SUBMISSIONS_PREFIX = 'submissions:';

/**
 * Gradebook toolbar, the same pattern as Participantes: search, a "Filtros" panel (group, status,
 * section), the one primary action (correct pending submissions), "Más acciones" (export and the
 * submissions of each challenge) and the cards/list toggle at the end. Active filters show as
 * removable chips underneath. The section filter narrows the challenge columns, so a roadmap with
 * many challenges still fits the screen.
 *
 * TEMPORARY: while the challenges screen is retired, a professor reaches the manual correction
 * queue and the submission tracking of each challenge from here.
 */
@Component({
  selector: 'app-cohort-grades-toolbar',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericDropdown,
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

        <generic-popover
          [(open)]="filtersOpen"
          [triggerLabel]="filtersButtonLabel()"
          [panelLabel]="'courses.grades.toolbar.filtersTitle' | t"
          placement="bottom"
          alignment="end"
          [width]="320"
        >
          <span popoverTrigger class="filters-trigger">
            <generic-icon name="sliders" [size]="14" label="" />
            {{ 'courses.grades.toolbar.filtersButton' | t }}
            @if (activeFilters().length > 0) {
              <generic-badge tone="primary" size="sm">{{ activeFilters().length }}</generic-badge>
            }
          </span>

          <div
            class="filters"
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
            <generic-select
              [(value)]="status"
              [label]="'courses.grades.toolbar.status' | t"
              [options]="statusOptions()"
            />
            @if (sectionOptions().length > 2) {
              <generic-select
                [(value)]="sectionId"
                [label]="'courses.grades.toolbar.section' | t"
                [options]="sectionOptions()"
              />
            }
            <!-- Each filter applies as soon as it changes; "Listo" only closes the panel. -->
            <div class="filters-actions">
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="activeFilters().length === 0"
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

        <div class="actions">
          @if (correctionsLink(); as link) {
            <a genericButton variant="primary" size="sm" class="button-content" [routerLink]="link">
              <generic-icon name="edit" [size]="14" label="" />
              {{ 'courses.grades.toolbar.corrections' | t }}
            </a>
          }
          <generic-dropdown
            [label]="'courses.grades.toolbar.moreActions' | t"
            align="right"
            [items]="moreItems()"
            (itemSelect)="onMoreAction($event)"
          />
          <generic-view-toggle
            class="view-toggle"
            [(mode)]="viewMode"
            [groupLabel]="'courses.grades.toolbar.viewGroup' | t"
            [cardsLabel]="'courses.grades.toolbar.cards' | t"
            [cardsTitle]="'courses.grades.toolbar.cardsTitle' | t"
            [listLabel]="'courses.grades.toolbar.list' | t"
            [listTitle]="'courses.grades.toolbar.listTitle' | t"
          />
        </div>
      </div>

      <!-- What is filtered, without reopening the panel: one chip per active filter. -->
      @if (activeFilters().length > 0) {
        <div
          class="active-filters"
          role="group"
          [attr.aria-label]="'courses.grades.toolbar.activeFilters' | t"
        >
          @for (filter of activeFilters(); track filter.key) {
            <generic-button
              variant="ghost"
              size="sm"
              class="filter-chip"
              [ariaLabel]="'courses.grades.toolbar.removeFilter' | t: { filter: filter.label }"
              (click)="removeFilter(filter.key)"
            >
              <span class="chip-content">
                {{ filter.label }}
                <generic-icon name="close" [size]="12" label="" />
              </span>
            </generic-button>
          }
          <generic-button variant="link" size="sm" (click)="clearFilters()">
            {{ 'courses.grades.toolbar.clearAll' | t }}
          </generic-button>
        </div>
      }
    </section>
  `,
  styleUrl: './cohort-grades-toolbar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesToolbarComponent {
  private readonly i18n = inject(I18nPort);

  /** Group options, the first one meaning "every group"; hidden when the cohort has no groups. */
  readonly groupOptions = input.required<GenericSelectOption[]>();
  /** Course status options, the first one meaning "every status". */
  readonly statusOptions = input.required<GenericSelectOption[]>();
  /**
   * Roadmap section options, the first one meaning "every section"; shown only when the roadmap
   * has more than one section.
   */
  readonly sectionOptions = input<GenericSelectOption[]>([]);
  /** Link to the manual correction queue; null hides it (only professors may correct). */
  readonly correctionsLink = input<string | null>(null);
  /** One entry per challenge, to open its submission tracking; empty leaves them out. */
  readonly submissionItems = input<GenericMenuItem[]>([]);
  /** False when the filters leave no student, so there is nothing to export. */
  readonly canExport = input(true);

  readonly search = model('');
  /** Selected group id, `''` for every group. */
  readonly groupId = model('');
  /** Selected course status, `''` for every status. */
  readonly status = model('');
  /** Section whose challenges are shown as columns, `''` for every section. */
  readonly sectionId = model('');
  readonly viewMode = model<ViewMode>('list');

  /** The CSV of the students the filters leave was requested. */
  readonly exportRequested = output();
  /** The submission tracking of a challenge was requested; emits the challenge id. */
  readonly submissionsRequested = output<string>();

  /** Whether the filters panel is open. */
  readonly filtersOpen = signal(false);

  /** Filters that are on, labelled "Grupo: 2W1", in the order of the panel. */
  readonly activeFilters = computed<ActiveFilter[]>(() => {
    this.i18n.lang();
    const label = (key: string, options: GenericSelectOption[], value: string): string => {
      const option = options.find(candidate => candidate.value === value);
      return `${this.i18n.t(`courses.grades.toolbar.${key}`)}: ${option?.label ?? value}`;
    };
    const active: ActiveFilter[] = [];
    if (this.groupId()) {
      active.push({ key: 'group', label: label('group', this.groupOptions(), this.groupId()) });
    }
    if (this.status()) {
      active.push({ key: 'status', label: label('status', this.statusOptions(), this.status()) });
    }
    if (this.sectionId()) {
      active.push({
        key: 'section',
        label: label('section', this.sectionOptions(), this.sectionId()),
      });
    }
    return active;
  });

  /** Accessible name of the filters button, with how many filters are on. */
  readonly filtersButtonLabel = computed(() => {
    this.i18n.lang();
    const count = this.activeFilters().length;
    return count > 0
      ? this.i18n.t('courses.grades.toolbar.filtersButtonActive', { count })
      : this.i18n.t('courses.grades.toolbar.filtersButton');
  });

  /** "Más acciones": the CSV export, then the submissions of each challenge. */
  readonly moreItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'export',
        label: this.i18n.t('courses.grades.export.button'),
        disabled: !this.canExport(),
      },
      ...this.submissionItems().map(item => ({
        ...item,
        id: `${SUBMISSIONS_PREFIX}${item.id}`,
        label: this.i18n.t('courses.grades.toolbar.submissionsOf', { challenge: item.label }),
      })),
    ];
  });

  onMoreAction(item: GenericMenuItem): void {
    if (item.id === 'export') {
      this.exportRequested.emit();
    } else if (item.id.startsWith(SUBMISSIONS_PREFIX)) {
      this.submissionsRequested.emit(item.id.slice(SUBMISSIONS_PREFIX.length));
    }
  }

  removeFilter(key: ActiveFilter['key']): void {
    if (key === 'group') this.groupId.set('');
    if (key === 'status') this.status.set('');
    if (key === 'section') this.sectionId.set('');
  }

  clearFilters(): void {
    this.groupId.set('');
    this.status.set('');
    this.sectionId.set('');
  }
}
