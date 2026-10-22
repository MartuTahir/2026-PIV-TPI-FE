import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Gradebook toolbar, laid out like the participants one: search, the export action and the
 * cards/list toggle on the first row, then the labelled filters. The section and challenge-type
 * filters narrow the challenge scope across practical and theoretical challenges.
 *
 * TEMPORARY: while the challenges screen is retired, a professor reaches the manual correction
 * queue and the submission tracking of each challenge from here.
 */
@Component({
  selector: 'app-cohort-grades-toolbar',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericDropdown,
    GenericIcon,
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
        <div class="actions">
          @if (correctionsLink(); as link) {
            <a genericButton variant="ghost" size="sm" class="button-content" [routerLink]="link">
              <generic-icon name="edit" [size]="14" label="" />
              {{ 'courses.grades.toolbar.corrections' | t }}
            </a>
          }
          @if (submissionItems().length) {
            <generic-dropdown
              [label]="'courses.grades.toolbar.submissions' | t"
              [items]="submissionItems()"
              (itemSelect)="submissionsRequested.emit($event.id)"
            />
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

      <div class="filters" role="group" [attr.aria-label]="'courses.grades.toolbar.filters' | t">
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
        @if (typeOptions().length > 1) {
          <generic-select
            class="filter"
            [(value)]="contentType"
            [label]="'courses.grades.toolbar.type' | t"
            [options]="typeOptions()"
          />
        }
        @if (sectionOptions().length > 2) {
          <generic-select
            class="filter"
            [(value)]="sectionId"
            [label]="'courses.grades.toolbar.section' | t"
            [options]="sectionOptions()"
          />
        }
      </div>
    </section>
  `,
  styleUrl: './cohort-grades-toolbar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesToolbarComponent {
  /** Group options, the first one meaning "every group"; hidden when the cohort has no groups. */
  readonly groupOptions = input.required<GenericSelectOption[]>();
  /** Course status options, the first one meaning "every status". */
  readonly statusOptions = input.required<GenericSelectOption[]>();
  /** Challenge modality options (All, Practical, Theoretical). */
  readonly typeOptions = input<GenericSelectOption[]>([]);
  /**
   * Roadmap section options, the first one meaning "every section"; shown only when the roadmap
   * has more than one section.
   */
  readonly sectionOptions = input<GenericSelectOption[]>([]);
  /** Link to the manual correction queue; null hides it (only professors may correct). */
  readonly correctionsLink = input<string | null>(null);
  /** One entry per challenge, to open its submission tracking; empty hides the menu. */
  readonly submissionItems = input<GenericMenuItem[]>([]);
  /** False when the filters leave no student, so there is nothing to export. */
  readonly canExport = input(true);

  readonly search = model('');
  /** Selected group id, `''` for every group. */
  readonly groupId = model('');
  /** Selected course status, `''` for every status. */
  readonly status = model('');
  /** Selected challenge content type (`'PRACTICAL' | 'THEORETICAL'`), `''` for every type. */
  readonly contentType = model('');
  /** Section whose challenges are shown, `''` for every section. */
  readonly sectionId = model('');
  readonly viewMode = model<ViewMode>('list');

  /** The CSV of the students the filters leave was requested. */
  readonly exportRequested = output();
  /** The submission tracking of a challenge was requested; emits the challenge id. */
  readonly submissionsRequested = output<string>();
}
