import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

import {
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** Gradebook toolbar, in list order: search, filters, then the cards/list toggle. */
@Component({
  selector: 'app-cohort-grades-toolbar',
  standalone: true,
  imports: [GenericSearchField, GenericSelect, GenericSwitch, GenericViewToggle, TPipe],
  template: `
    <div class="toolbar" role="group" [attr.aria-label]="'courses.grades.toolbar.label' | t">
      <generic-search-field
        class="search"
        [(value)]="search"
        [label]="'courses.grades.toolbar.searchLabel' | t"
        [placeholder]="'courses.grades.toolbar.searchPlaceholder' | t"
        [clearLabel]="'courses.grades.toolbar.clearSearch' | t"
      />
      @if (groupOptions().length > 1) {
        <generic-select
          class="filter"
          [(value)]="groupId"
          [label]="'courses.grades.toolbar.group' | t"
          [options]="groupOptions()"
        />
      }
      <generic-select
        class="filter"
        [(value)]="status"
        [label]="'courses.grades.toolbar.status' | t"
        [options]="statusOptions()"
      />
      <generic-switch
        class="pending"
        [(checked)]="onlyPending"
        [label]="'courses.grades.toolbar.onlyPending' | t"
      />
      <generic-view-toggle
        class="view"
        [(mode)]="viewMode"
        [groupLabel]="'courses.grades.toolbar.viewGroup' | t"
        [cardsLabel]="'courses.grades.toolbar.cards' | t"
        [cardsTitle]="'courses.grades.toolbar.cardsTitle' | t"
        [listLabel]="'courses.grades.toolbar.list' | t"
        [listTitle]="'courses.grades.toolbar.listTitle' | t"
      />
    </div>
  `,
  styleUrl: './cohort-grades-toolbar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesToolbarComponent {
  /** Group options, the first one meaning "every group"; hidden when the cohort has no groups. */
  readonly groupOptions = input.required<GenericSelectOption[]>();
  /** Course status options, the first one meaning "every status". */
  readonly statusOptions = input.required<GenericSelectOption[]>();

  readonly search = model('');
  /** Selected group id, `''` for every group. */
  readonly groupId = model('');
  /** Selected course status, `''` for every status. */
  readonly status = model('');
  readonly onlyPending = model(false);
  readonly viewMode = model<ViewMode>('list');
}
