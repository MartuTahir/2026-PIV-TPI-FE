import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDateField,
  GenericInput,
  GenericDisclosure,
  GenericDrawer,
  GenericSelect,
  GenericSelectOption,
  GenericStep,
  GenericStepper,
  GenericSwitch,
  GenericTimeField,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { errorCodeMessageKey } from '../../../../core/models/problem-details.model';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import {
  addDaysIso,
  addHoursTime,
  addMonthsIso,
  DEFAULT_CLASS_LENGTH_HOURS,
  DEFAULT_COHORT_LENGTH_MONTHS,
  DEFAULT_RANGE_DAYS,
  formatDisplayDate,
} from '../../data-access/cohort-dates';
import {
  COHORT_COLOR_OPTIONS,
  cohortDisplayName,
  DISPLAY_NAME_MAX_LENGTH,
  LONG_DESCRIPTION_MAX_LENGTH,
  readCohortSettings,
  SHORT_DESCRIPTION_MAX_LENGTH,
} from '../../data-access/cohort-settings.models';
import {
  CloneCourseCohortRequest,
  CohortModality,
  CourseCohortItem,
  CreateCourseCohortRequest,
} from '../../data-access/course-cohort.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

export interface ProfessorOption {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

/** Year of an ISO start date (YYYY-MM-DD), or the current year when there is none yet. */
function cohortYear(startDate: string): number {
  const year = Number(startDate.slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : new Date().getFullYear();
}

@Component({
  selector: 'app-course-cohort-form-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDateField,
    GenericInput,
    GenericDisclosure,
    GenericDrawer,
    GenericSelect,
    GenericStepper,
    GenericSwitch,
    GenericTimeField,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [closeLabel]="'common.actions.close' | t"
      [open]="true"
      [title]="modalTitle()"
      [subtitle]="'courses.cohortForm.subtitle' | t"
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <div class="stepper-header">
        <generic-stepper
          [steps]="steps()"
          [currentIndex]="currentStep()"
          (stepClick)="onStepClick($event.index)"
        />
      </div>

      <form #cohortForm class="modal-form" (submit)="submit($event)" novalidate>
        <p class="visually-hidden" role="status">{{ errorSummary() }}</p>
        @if (requestError()) {
          <generic-callout
            #requestErrorCallout
            tone="danger"
            [title]="'courses.cohortForm.errorTitle' | t"
          >
            <p>{{ requestError() }}</p>
          </generic-callout>
        }
        @if (loadError()) {
          <generic-callout tone="danger" [title]="'courses.cohortForm.loadErrorTitle' | t">
            <p>{{ loadError() }}</p>
            <generic-button action variant="ghost" size="sm" (click)="loadRetried.emit()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          </generic-callout>
        }

        <!-- STEP 0: base course and assigned professors (or clone-origin course selection) -->
        @if (currentStep() === 0) {
          <div class="step-content">
            @if (!initialCohort() && existingCohorts().length > 0) {
              <div
                class="grid-2"
                role="group"
                [attr.aria-label]="'courses.cohortForm.modeLabel' | t"
              >
                <button
                  type="button"
                  class="pill-btn"
                  [class.active]="creationMode() === 'NEW'"
                  [attr.aria-pressed]="creationMode() === 'NEW'"
                  (click)="setCreationMode('NEW')"
                >
                  {{ 'courses.cohortForm.modeNew' | t }}
                </button>
                <button
                  type="button"
                  class="pill-btn"
                  [class.active]="creationMode() === 'CLONE'"
                  [attr.aria-pressed]="creationMode() === 'CLONE'"
                  (click)="setCreationMode('CLONE')"
                >
                  {{ 'courses.cohortForm.modeClone' | t }}
                </button>
              </div>
            }
            @if (creationMode() === 'CLONE') {
              <!-- Searchable dropdown of the clone-origin course -->
              <div class="search-box">
                <label class="field-label tpi-req" for="origin-search-input">
                  {{ 'courses.cohortForm.originLabel' | t }}
                </label>
                <div class="search-inner">
                  <input
                    id="origin-search-input"
                    class="arcade-search-input"
                    type="text"
                    [placeholder]="'courses.cohortForm.originPlaceholder' | t"
                    autocomplete="off"
                    [disabled]="submitting() || !!cloneOriginCohort()"
                    [value]="originCohortSearch()"
                    (input)="onOriginCohortSearchInput($event)"
                    (focus)="isOriginDropdownOpen.set(true)"
                  />
                  @if (!cloneOriginCohort()) {
                    <button
                      type="button"
                      class="dropdown-arrow"
                      [attr.aria-label]="'courses.cohortForm.originToggle' | t"
                      [disabled]="submitting()"
                      (click)="toggleOriginDropdown()"
                    >
                      ▼
                    </button>
                  }
                </div>

                @if (originCohortIdError()) {
                  <span class="error-msg">{{ originCohortIdError() }}</span>
                }

                @if (isOriginDropdownOpen()) {
                  <div class="dropdown-menu-list" role="listbox">
                    @if (filteredOriginCohorts().length === 0) {
                      <div class="dropdown-empty">{{ 'courses.cohortForm.originEmpty' | t }}</div>
                    } @else {
                      @for (cohort of filteredOriginCohorts(); track cohort.id) {
                        <button
                          type="button"
                          class="dropdown-menu-item"
                          [class.selected]="cohort.id === selectedOriginCohortId()"
                          role="option"
                          [attr.aria-selected]="cohort.id === selectedOriginCohortId()"
                          (click)="selectOriginCohort(cohort)"
                        >
                          <div class="prof-item-content">
                            <strong class="item-name">{{ getCohortDisplayName(cohort) }}</strong>
                            <span class="item-sub">
                              {{
                                'courses.cohortForm.originItemPeriod'
                                  | t
                                    : {
                                        name: cohort.courseBaseName,
                                        start: cohort.startDate,
                                        end: cohort.endDate,
                                      }
                              }}
                            </span>
                          </div>
                        </button>
                      }
                    }
                  </div>
                }
              </div>

              <div class="required-field">
                <generic-input
                  [label]="'courses.cohortForm.newName' | t"
                  [required]="true"
                  [placeholder]="'courses.cohortForm.newNamePlaceholder' | t"
                  [maxlength]="displayNameMaxLength"
                  [error]="nameConflictError() || cohortNameError()"
                  [disabled]="submitting()"
                  [(value)]="cohortName"
                />
                <div class="tpi-field name-foot">
                  <span class="foot">
                    <span class="tpi-messages"></span>
                    <span class="tpi-hint tpi-num count">
                      <span aria-hidden="true">
                        {{ cohortName().length }}/{{ displayNameMaxLength }}
                      </span>
                      <span class="tpi-sr-only">
                        {{
                          'courses.settingsForm.displayNameCount'
                            | t: { used: cohortName().length, max: displayNameMaxLength }
                        }}
                      </span>
                    </span>
                  </span>
                </div>
              </div>

              <div class="grid-2">
                <generic-date-field
                  [label]="'courses.cohortForm.startDate' | t"
                  [required]="true"
                  [min]="todayIso"
                  [error]="startDateError()"
                  [value]="startDate()"
                  (valueChange)="onStartDate($event)"
                  [placeholder]="'common.dateField.placeholder' | t"
                  [pickerLabel]="'common.dateField.picker' | t"
                  [previousMonthLabel]="'common.dateField.previousMonth' | t"
                  [nextMonthLabel]="'common.dateField.nextMonth' | t"
                  [invalidLabel]="'common.dateField.invalid' | t"
                  [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                  [locale]="locale()"
                  [disabled]="submitting()"
                />
                <generic-date-field
                  [label]="'courses.cohortForm.endDate' | t"
                  [hint]="'courses.cohortForm.endDateHint' | t"
                  [required]="true"
                  [min]="startDate() || todayIso"
                  [error]="endDateError()"
                  [value]="endDate()"
                  (valueChange)="onEndDate($event)"
                  [placeholder]="'common.dateField.placeholder' | t"
                  [pickerLabel]="'common.dateField.picker' | t"
                  [previousMonthLabel]="'common.dateField.previousMonth' | t"
                  [nextMonthLabel]="'common.dateField.nextMonth' | t"
                  [invalidLabel]="'common.dateField.invalid' | t"
                  [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                  [locale]="locale()"
                  [disabled]="submitting()"
                />
              </div>
            } @else {
              <!-- Searchable Dropdown de Materia -->
              <div class="search-box">
                <label class="field-label tpi-req" for="course-search-input">
                  {{ 'courses.cohortForm.subjectLabel' | t }}
                </label>
                <div class="subject-input-row">
                  <div class="search-inner">
                    <input
                      id="course-search-input"
                      class="arcade-search-input"
                      type="text"
                      [placeholder]="'courses.cohortForm.subjectPlaceholder' | t"
                      autocomplete="off"
                      [disabled]="submitting()"
                      [value]="courseBaseSearch()"
                      (input)="onCourseSearchInput($event)"
                      (focus)="isCourseDropdownOpen.set(true)"
                    />
                    <button
                      type="button"
                      class="dropdown-arrow"
                      [attr.aria-label]="'courses.cohortForm.subjectToggle' | t"
                      [disabled]="submitting()"
                      (click)="toggleCourseDropdown()"
                    >
                      ▼
                    </button>
                  </div>
                  @if (canCreateCourseBase()) {
                    <generic-button
                      type="button"
                      variant="secondary"
                      [disabled]="submitting()"
                      (click)="requestCreateCourseBase()"
                    >
                      {{ 'courses.cohortForm.createSubject' | t }}
                    </generic-button>
                  }
                </div>

                @if (courseBaseIdError()) {
                  <span class="error-msg">{{ courseBaseIdError() }}</span>
                }

                @if (isCourseDropdownOpen()) {
                  <div class="dropdown-menu-list" role="listbox">
                    @if (filteredCourseBases().length === 0) {
                      <div class="dropdown-empty">{{ 'courses.cohortForm.subjectEmpty' | t }}</div>
                    } @else {
                      @for (course of filteredCourseBases(); track course.id) {
                        <button
                          type="button"
                          class="dropdown-menu-item"
                          [class.selected]="course.id === courseBaseId()"
                          role="option"
                          [attr.aria-selected]="course.id === courseBaseId()"
                          (click)="selectCourseBase(course)"
                        >
                          <span class="item-name">{{ course.name }}</span>
                        </button>
                      }
                    }
                  </div>
                }
              </div>

              <!-- Nombre del curso -->
              <div>
                <generic-input
                  [label]="'courses.cohortForm.courseName' | t"
                  [placeholder]="'courses.cohortForm.courseNamePlaceholder' | t"
                  [maxlength]="displayNameMaxLength"
                  [error]="nameConflictError()"
                  [disabled]="submitting()"
                  [(value)]="displayName"
                />
                <div class="tpi-field name-foot">
                  <span class="foot">
                    <span class="tpi-messages">
                      @if (suggestedDisplayName()) {
                        <span class="tpi-hint">
                          {{
                            'courses.cohortForm.courseNameHint'
                              | t: { name: suggestedDisplayName() }
                          }}
                        </span>
                      }
                    </span>
                    <span class="tpi-hint tpi-num count">
                      <span aria-hidden="true">
                        {{ displayName().length }}/{{ displayNameMaxLength }}
                      </span>
                      <span class="tpi-sr-only">
                        {{
                          'courses.settingsForm.displayNameCount'
                            | t: { used: displayName().length, max: displayNameMaxLength }
                        }}
                      </span>
                    </span>
                  </span>
                </div>
              </div>

              <div class="grid-2">
                <generic-date-field
                  [label]="'courses.cohortForm.startDate' | t"
                  [required]="true"
                  [min]="todayIso"
                  [error]="startDateError()"
                  [value]="startDate()"
                  (valueChange)="onStartDate($event)"
                  [placeholder]="'common.dateField.placeholder' | t"
                  [pickerLabel]="'common.dateField.picker' | t"
                  [previousMonthLabel]="'common.dateField.previousMonth' | t"
                  [nextMonthLabel]="'common.dateField.nextMonth' | t"
                  [invalidLabel]="'common.dateField.invalid' | t"
                  [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                  [locale]="locale()"
                  [disabled]="submitting()"
                />
                <generic-date-field
                  [label]="'courses.cohortForm.endDate' | t"
                  [hint]="'courses.cohortForm.endDateHint' | t"
                  [required]="true"
                  [min]="startDate() || todayIso"
                  [error]="endDateError()"
                  [value]="endDate()"
                  (valueChange)="onEndDate($event)"
                  [placeholder]="'common.dateField.placeholder' | t"
                  [pickerLabel]="'common.dateField.picker' | t"
                  [previousMonthLabel]="'common.dateField.previousMonth' | t"
                  [nextMonthLabel]="'common.dateField.nextMonth' | t"
                  [invalidLabel]="'common.dateField.invalid' | t"
                  [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                  [locale]="locale()"
                  [disabled]="submitting()"
                />
              </div>

              <div class="grid-gap">
                <span class="field-label" id="cohort-modality-label">
                  {{ 'courses.cohortForm.modalityLabel' | t }}
                </span>
                <div
                  class="modality-pills"
                  role="radiogroup"
                  aria-labelledby="cohort-modality-label"
                >
                  <button
                    type="button"
                    class="pill-btn"
                    [class.active]="modality() === 'PRESENTIAL'"
                    (click)="modality.set('PRESENTIAL')"
                  >
                    {{ 'courses.cohortForm.modalityPills.PRESENTIAL' | t }}
                  </button>
                  <button
                    type="button"
                    class="pill-btn"
                    [class.active]="modality() === 'VIRTUAL'"
                    (click)="modality.set('VIRTUAL')"
                  >
                    {{ 'courses.cohortForm.modalityPills.VIRTUAL' | t }}
                  </button>
                  <button
                    type="button"
                    class="pill-btn"
                    [class.active]="modality() === 'HYBRID'"
                    (click)="modality.set('HYBRID')"
                  >
                    {{ 'courses.cohortForm.modalityPills.HYBRID' | t }}
                  </button>
                </div>
              </div>
            }
          </div>
        }

        <!-- STEP 1: optional details of a new course, or the dates of a clone -->
        @if (currentStep() === 1) {
          <div class="step-content">
            @if (creationMode() === 'NEW') {
              <p class="details-hint">{{ 'courses.cohortForm.detailsHint' | t }}</p>
              <generic-disclosure flush [title]="'courses.cohortForm.groups.presentation' | t">
                <div class="group-body">
                  <!-- Descripciones -->
                  <div class="descriptions">
                    <generic-textarea
                      [label]="'courses.cohortForm.description' | t"
                      [placeholder]="'courses.cohortForm.descriptionPlaceholder' | t"
                      [maxLength]="shortDescriptionMaxLength"
                      [showCount]="true"
                      [rows]="3"
                      [disabled]="submitting()"
                      [(value)]="description"
                    />

                    <generic-textarea
                      [label]="'courses.cohortForm.longDescription' | t"
                      [placeholder]="'courses.cohortForm.longDescriptionPlaceholder' | t"
                      [maxLength]="longDescriptionMaxLength"
                      [showCount]="true"
                      [rows]="4"
                      [disabled]="submitting()"
                      [(value)]="longDescription"
                    />
                  </div>
                  <div class="color-select-row">
                    <generic-select
                      [label]="'courses.cohortForm.color' | t"
                      [options]="colorOptions()"
                      [disabled]="submitting()"
                      [value]="selectsReady() ? color() : ''"
                      (valueChange)="color.set($event)"
                    />
                    @if (color()) {
                      <span class="swatch" [style.background]="color()" aria-hidden="true"></span>
                    }
                  </div>
                  <!-- Tags / Etiquetas -->
                  <generic-input
                    [label]="'courses.cohortForm.tags' | t"
                    [placeholder]="'courses.cohortForm.tagsPlaceholder' | t"
                    [disabled]="submitting()"
                    [(value)]="tags"
                  />
                </div>
              </generic-disclosure>
              <generic-disclosure flush [title]="'courses.cohortForm.groups.schedule' | t">
                <div class="group-body">
                  <div class="grid-2">
                    <generic-time-field
                      [label]="'courses.cohortForm.startTime' | t"
                      [hint]="'courses.cohortForm.startTimeHint' | t"
                      [hourLabel]="'courses.cohortForm.hourLabel' | t"
                      [minuteLabel]="'courses.cohortForm.minuteLabel' | t"
                      [disabled]="submitting()"
                      [value]="startTime()"
                      (valueChange)="onStartTime($event)"
                    />
                    <generic-time-field
                      [label]="'courses.cohortForm.endTime' | t"
                      [hint]="'courses.cohortForm.endTimeHint' | t"
                      [hourLabel]="'courses.cohortForm.hourLabel' | t"
                      [minuteLabel]="'courses.cohortForm.minuteLabel' | t"
                      [disabled]="submitting()"
                      [value]="endTime()"
                      (valueChange)="onEndTime($event)"
                    />
                  </div>

                  <generic-input
                    [label]="'courses.cohortForm.classroom' | t"
                    [placeholder]="'courses.cohortForm.classroomPlaceholder' | t"
                    [disabled]="submitting()"
                    [(value)]="classroom"
                  />
                </div>
              </generic-disclosure>
              <generic-disclosure flush [title]="'courses.cohortForm.groups.enrollment' | t">
                <div class="group-body">
                  <generic-checkbox
                    class="full-row"
                    [label]="'courses.cohortForm.enrollmentPeriodToggle' | t"
                    [disabled]="submitting()"
                    [checked]="enrollmentPeriodOn()"
                    (checkedChange)="onEnrollmentPeriodToggle($event)"
                  />
                  @if (enrollmentPeriodOn()) {
                    <generic-date-field
                      [label]="'courses.cohortForm.enrollmentStart' | t"
                      [min]="todayIso"
                      [max]="endDate()"
                      [value]="enrollmentStartDate()"
                      (valueChange)="onEnrollmentStart($event)"
                      [placeholder]="'common.dateField.placeholder' | t"
                      [pickerLabel]="'common.dateField.picker' | t"
                      [previousMonthLabel]="'common.dateField.previousMonth' | t"
                      [nextMonthLabel]="'common.dateField.nextMonth' | t"
                      [invalidLabel]="'common.dateField.invalid' | t"
                      [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                      [locale]="locale()"
                      [disabled]="submitting()"
                    />
                    <generic-date-field
                      [label]="'courses.cohortForm.enrollmentDeadline' | t"
                      [min]="enrollmentStartDate() || todayIso"
                      [max]="endDate()"
                      [error]="enrollmentDeadlineError()"
                      [value]="enrollmentDeadline()"
                      (valueChange)="onEnrollmentDeadline($event)"
                      [placeholder]="'common.dateField.placeholder' | t"
                      [pickerLabel]="'common.dateField.picker' | t"
                      [previousMonthLabel]="'common.dateField.previousMonth' | t"
                      [nextMonthLabel]="'common.dateField.nextMonth' | t"
                      [invalidLabel]="'common.dateField.invalid' | t"
                      [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                      [locale]="locale()"
                      [disabled]="submitting()"
                    />
                  }
                  <generic-checkbox
                    class="full-row"
                    [label]="'courses.cohortForm.capacityToggle' | t"
                    [disabled]="submitting()"
                    [checked]="capacityOn()"
                    (checkedChange)="onCapacityToggle($event)"
                  />
                  @if (capacityOn()) {
                    <generic-input
                      type="number"
                      [label]="'courses.cohortForm.maxStudents' | t"
                      [hint]="'courses.cohortForm.maxStudentsHint' | t"
                      [error]="maxStudentsError()"
                      [disabled]="submitting()"
                      [(value)]="maxStudents"
                    />
                  }
                </div>
              </generic-disclosure>
              <generic-disclosure flush [title]="'courses.cohortForm.groups.staff' | t">
                <div class="group-body">
                  <!-- Searchable Dropdown de Profesores (Multi-Docente) -->
                  <div class="grid-gap">
                    <div class="flex-between">
                      <label class="field-label" for="prof-search-input">
                        {{ 'courses.cohortForm.staffLabel' | t }}
                      </label>
                      @if (canAddSelf()) {
                        <button
                          type="button"
                          class="cyan-btn"
                          [disabled]="submitting()"
                          (click)="addSelfAsProfessor()"
                        >
                          {{ 'courses.cohortForm.addSelf' | t }}
                        </button>
                      }
                    </div>

                    <!-- Badges de profesores asignados -->
                    <div
                      class="assigned-chips-container"
                      [attr.aria-label]="'courses.cohortForm.assignedAria' | t"
                    >
                      @if (assignedProfessors().length === 0) {
                        <span class="no-prof-hint">
                          {{ 'courses.cohortForm.autoAssignHint' | t }}
                        </span>
                      } @else {
                        @for (prof of assignedProfessors(); track prof.id) {
                          <span class="prof-chip">
                            <generic-badge tone="primary" appearance="solid" size="sm">
                              {{ prof.name }}
                            </generic-badge>
                            <generic-button
                              variant="ghost"
                              size="sm"
                              destructive
                              [ariaLabel]="
                                'courses.cohortForm.removeProfessor' | t: { name: prof.name }
                              "
                              [disabled]="submitting()"
                              (click)="removeProfessor(prof.id)"
                            >
                              {{ 'common.actions.delete' | t }}
                            </generic-button>
                          </span>
                        }
                      }
                    </div>

                    <!-- Input buscador de profesores -->
                    <div class="search-box">
                      <div class="search-inner">
                        <input
                          id="prof-search-input"
                          class="arcade-search-input"
                          type="text"
                          [placeholder]="'courses.cohortForm.profPlaceholder' | t"
                          autocomplete="off"
                          [disabled]="submitting()"
                          [value]="professorSearch()"
                          (input)="onProfSearchInput($event)"
                          (focus)="isProfDropdownOpen.set(true)"
                        />
                        <button
                          type="button"
                          class="dropdown-arrow"
                          [attr.aria-label]="'courses.cohortForm.profToggle' | t"
                          [disabled]="submitting()"
                          (click)="toggleProfDropdown()"
                        >
                          ▼
                        </button>
                      </div>

                      @if (isProfDropdownOpen()) {
                        <div class="dropdown-menu-list" role="listbox">
                          @if (filteredProfessors().length === 0) {
                            <div class="dropdown-empty">
                              {{ 'courses.cohortForm.profEmpty' | t }}
                            </div>
                          } @else {
                            @for (prof of filteredProfessors(); track prof.id) {
                              <button
                                type="button"
                                class="dropdown-menu-item"
                                role="option"
                                aria-selected="false"
                                (click)="addProfessor(prof)"
                              >
                                <div class="prof-item-content">
                                  <strong class="item-name">{{ prof.name }}</strong>
                                  @if (prof.email) {
                                    <span class="item-sub">{{ prof.email }}</span>
                                  }
                                </div>
                                <span class="add-tag">{{ 'courses.cohortForm.add' | t }}</span>
                              </button>
                            }
                          }
                        </div>
                      }
                    </div>
                  </div>
                </div>
              </generic-disclosure>
              <generic-disclosure flush [title]="'courses.cohortForm.groups.advanced' | t">
                <div class="group-body">
                  <div class="field-box">
                    <span class="field-label" id="ai-enabled-label">
                      {{ 'courses.cohortForm.aiLabel' | t }}
                    </span>
                    <generic-switch
                      [label]="'courses.cohortForm.aiSwitch' | t"
                      aria-labelledby="ai-enabled-label"
                      [disabled]="submitting() || !canEnableAi()"
                      [(checked)]="aiEnabled"
                    />
                    @if (!canEnableAi()) {
                      <span class="error-msg">
                        {{ 'courses.cohortForm.aiBlocked' | t }}
                      </span>
                    }
                  </div>
                  <div class="field-box" role="group" aria-labelledby="visible-to-students-label">
                    <span class="field-label" id="visible-to-students-label">
                      {{ 'courses.cohortForm.visibility' | t }}
                    </span>
                    <generic-switch
                      [label]="'courses.cohortForm.visibilityStudents' | t"
                      [disabled]="submitting()"
                      [checked]="visibility() === 'PUBLIC'"
                      (checkedChange)="onVisibleToStudentsChange($event)"
                    />
                  </div>
                  <!-- Integración GitHub -->
                  <generic-input
                    [label]="'courses.cohortForm.gitOrg' | t"
                    [placeholder]="'courses.cohortForm.gitOrgPlaceholder' | t"
                    [disabled]="submitting()"
                    [(value)]="gitOrganization"
                  />
                </div>
              </generic-disclosure>
            } @else {
              <p class="details-hint">
                {{ 'courses.cohortForm.cloneFrom' | t: { name: selectedOriginCohortName() } }}
              </p>
              <fieldset class="copy-group">
                <legend class="field-label">
                  {{ 'courses.cohortForm.copyGroups.content' | t }}
                </legend>
                <generic-checkbox
                  [label]="'courses.cohortForm.inherit.sections' | t"
                  [disabled]="submitting()"
                  [(checked)]="inheritSections"
                />
                <generic-checkbox
                  [label]="'courses.cohortForm.inherit.restrictions' | t"
                  [disabled]="submitting()"
                  [(checked)]="inheritRestrictions"
                />
              </fieldset>
              <fieldset class="copy-group">
                <legend class="field-label">
                  {{ 'courses.cohortForm.copyGroups.people' | t }}
                </legend>
                <generic-checkbox
                  [label]="'courses.cohortForm.inherit.professors' | t"
                  [disabled]="submitting()"
                  [(checked)]="inheritProfessors"
                />
              </fieldset>
              <fieldset class="copy-group">
                <legend class="field-label">
                  {{ 'courses.cohortForm.copyGroups.config' | t }}
                </legend>
                <generic-checkbox
                  [label]="'courses.cohortForm.settingsAll' | t"
                  [disabled]="submitting()"
                  [checked]="inheritSettings()"
                  (checkedChange)="onAllSettingsToggle($event)"
                />
                @if (!inheritSettings()) {
                  <div class="copy-options">
                    <generic-checkbox
                      [label]="'courses.cohortForm.inherit.modality' | t"
                      [disabled]="submitting()"
                      [checked]="inheritModality()"
                      (checkedChange)="setSettingInheritance('modality', $event)"
                    />
                    <generic-checkbox
                      [label]="'courses.cohortForm.inherit.schedule' | t"
                      [disabled]="submitting()"
                      [checked]="inheritSchedule()"
                      (checkedChange)="setSettingInheritance('schedule', $event)"
                    />
                    <generic-checkbox
                      [label]="'courses.cohortForm.inherit.capacity' | t"
                      [disabled]="submitting()"
                      [checked]="inheritCapacity()"
                      (checkedChange)="setSettingInheritance('capacity', $event)"
                    />
                    <generic-checkbox
                      [label]="'courses.cohortForm.inherit.description' | t"
                      [disabled]="submitting()"
                      [checked]="inheritDescription()"
                      (checkedChange)="setSettingInheritance('description', $event)"
                    />
                    <generic-checkbox
                      [label]="'courses.cohortForm.inherit.color' | t"
                      [disabled]="submitting()"
                      [checked]="inheritColor()"
                      (checkedChange)="setSettingInheritance('color', $event)"
                    />
                    <generic-checkbox
                      [label]="'courses.cohortForm.inherit.tags' | t"
                      [disabled]="submitting()"
                      [checked]="inheritTags()"
                      (checkedChange)="setSettingInheritance('tags', $event)"
                    />
                    <generic-checkbox
                      [label]="'courses.cohortForm.inherit.visibility' | t"
                      [disabled]="submitting()"
                      [checked]="inheritVisibility()"
                      (checkedChange)="setSettingInheritance('visibility', $event)"
                    />
                  </div>
                }
              </fieldset>
              <generic-input
                [label]="'courses.cohortForm.gitOrg' | t"
                [placeholder]="'courses.cohortForm.gitOrgPlaceholder' | t"
                [disabled]="submitting()"
                [(value)]="gitOrganization"
              />
            }
          </div>
        }
      </form>

      <div footer class="modal-actions">
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="submitting()"
          (click)="onCancelOrBack()"
        >
          {{ (currentStep() === 0 ? 'courses.common.cancel' : 'courses.cohortForm.previous') | t }}
        </generic-button>

        <div class="actions-end">
          <!-- Next even though the details are optional, so they are seen before creating. -->
          @if (currentStep() === 0) {
            <generic-button
              type="button"
              variant="primary"
              [disabled]="submitting()"
              (click)="nextStep()"
            >
              {{ 'courses.cohortForm.next' | t }}
            </generic-button>
          }
          @if (currentStep() === 1) {
            <generic-button
              type="button"
              variant="primary"
              (click)="cohortForm.requestSubmit()"
              [disabled]="submitting() || (creationMode() === 'NEW' && courseBases().length === 0)"
            >
              {{
                (submitting()
                  ? 'courses.cohortForm.processing'
                  : creationMode() === 'CLONE'
                    ? 'courses.cohortForm.confirmClone'
                    : 'courses.cohortForm.confirmCreate'
                ) | t
              }}
            </generic-button>
          }
        </div>
      </div>
    </generic-drawer>
  `,
  styles: `
    :host {
      display: block;
      --line: 1px solid var(--border-subtle);
    }
    .copy-group {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      border: 0;
    }

    .copy-options {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: 0.5rem 1rem;
      padding-left: 1.75rem;
    }

    .details-hint {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    /* Short fields share a row; long texts and lists take the full width (standards, section 8). */
    .group-body {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      align-items: start;
      gap: 1rem;
      padding-block: 0.5rem 1rem;
    }

    .group-body > .grid-2 {
      display: contents;
    }

    .group-body > .full-row,
    .group-body > .descriptions,
    .group-body > .grid-gap {
      grid-column: 1 / -1;
    }

    .actions-end {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .stepper-header {
      margin-bottom: 0.75rem;
      padding-bottom: 0.75rem;
      border-bottom: var(--line);
    }
    .modal-form,
    .step-content,
    .grid-gap {
      display: grid;
      gap: 0.75rem;
    }
    .descriptions {
      display: grid;
      gap: 0.4rem;
    }
    .grid-2,
    .modality-pills {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }
    .modality-pills {
      grid-template-columns: repeat(3, 1fr);
    }
    .pill-btn,
    .arcade-search-input {
      border: var(--line);
      border-radius: 4px;
      background: var(--bg-surface);
    }
    .pill-btn {
      padding: 0.5rem 0.75rem;
      color: var(--tpi-text-secondary);
      font: inherit;
      cursor: pointer;
      text-align: center;
    }
    .pill-btn.active,
    .pill-btn.selected {
      border-color: var(--tpi-primary);
      background: color-mix(in srgb, var(--tpi-primary) 15%, transparent);
      color: var(--tpi-primary);
      font-weight: 600;
    }
    .pill-btn.lg {
      min-height: 2.75rem;
      color: var(--text-primary);
      font-weight: 600;
    }
    .pill-btn:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }
    .search-box,
    .search-inner {
      position: relative;
    }
    .search-inner {
      display: flex;
      align-items: center;
    }
    .subject-input-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .subject-input-row .search-inner {
      flex: 1;
      min-width: 0;
    }
    .arcade-search-input {
      width: 100%;
      height: 2.5rem;
      padding: 0 2rem 0 0.75rem;
      color: var(--text-primary);
      outline: none;
    }
    .arcade-search-input:focus {
      border-color: var(--tpi-primary);
    }
    .dropdown-arrow,
    .cyan-btn {
      border: 0;
      background: none;
      cursor: pointer;
    }
    .dropdown-arrow {
      position: absolute;
      right: 0.75rem;
      font-size: 0.7rem;
      color: var(--tpi-text-secondary);
    }
    .dropdown-menu-list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: 50;
      max-height: 10rem;
      overflow-y: auto;
      background: var(--bg-surface);
      border: 1px solid var(--tpi-primary);
      border-radius: 4px;
      margin-top: 0.25rem;
    }
    .dropdown-menu-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 0.5rem 0.75rem;
      cursor: pointer;
      color: inherit;
      font: inherit;
      text-align: left;
      background: transparent;
      border: 0;
      border-bottom: var(--line);
    }
    .dropdown-menu-item:hover,
    .dropdown-menu-item.selected {
      background: color-mix(in srgb, var(--tpi-primary) 12%, transparent);
    }
    .dropdown-empty {
      padding: 0.75rem;
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
      text-align: center;
    }
    .flex-between {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .modal-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
    }
    .assigned-chips-container {
      flex-wrap: wrap;
    }
    .assigned-chips-container,
    .color-select-row {
      display: flex;
      gap: 0.5rem;
    }
    .assigned-chips-container {
      align-items: center;
    }
    .prof-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: color-mix(in srgb, var(--tpi-primary) 10%, transparent);
      border: 1px solid var(--tpi-primary);
      border-radius: 4px;
      padding: 0.15rem 0.4rem;
    }
    .cyan-btn {
      padding: 0;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .color-select-row {
      align-items: flex-end;
    }
    .swatch {
      width: 2rem;
      height: 2rem;
      flex-shrink: 0;
      border-radius: 50%;
      border: var(--line);
      margin-bottom: 0.25rem;
    }
    .prof-item-content {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.15rem 0.75rem;
      min-width: 0;
    }
    .item-sub,
    .no-prof-hint {
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
    }
    .field-label {
      display: block;
      font:
        600 0.85rem var(--font-arcade),
        sans-serif;
      margin-bottom: 0.25rem;
    }
    .add-tag {
      font-size: 0.75rem;
      font-weight: 600;
    }
    .cyan-btn,
    .add-tag {
      color: var(--tpi-primary);
    }
    .no-prof-hint {
      font-size: 0.8rem;
      font-style: italic;
    }
    .error-msg {
      font-size: 0.75rem;
      color: var(--tpi-danger);
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    /* Same foot as GenericTextarea (hint on the left, count on the right); the kit styles
       .tpi-hint only inside a .tpi-field, hence the wrapper. */
    .name-foot {
      margin-top: var(--space-1);
    }
    .name-foot .foot {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .name-foot .tpi-messages {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .name-foot .count {
      flex-shrink: 0;
      margin-left: auto;
    }
    @media (max-width: 36rem) {
      .grid-2,
      .modality-pills {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCohortFormModalComponent {
  private readonly elementRef = inject(ElementRef);
  private readonly authService = inject(AuthService, { optional: true });
  private readonly i18n = inject(I18nPort);

  readonly title = input<string>('');
  readonly initialCohort = input<CourseCohortItem | null>(null);
  readonly cloneOriginCohort = input<CourseCohortItem | null>(null);
  readonly existingCohorts = input<CourseCohortItem[]>([]);
  readonly courseBases = input<CourseBaseResponse[]>([]);
  readonly professors = input<ProfessorOption[]>([]);
  readonly initialCourseBaseId = input<string>('');
  readonly submitting = input(false);
  readonly requestError = input('');
  private readonly requestErrorCallout = viewChild('requestErrorCallout', { read: ElementRef });
  /** Why part of the form's options could not be loaded; the form stays usable without them. */
  readonly loadError = input('');
  /** True when the backend rejected the last submit because the course name is taken. */
  readonly nameConflict = input(false);
  /** Shows the "new subject" action next to the subject picker; the parent opens the subject form. */
  readonly canCreateCourseBase = input(false);
  readonly createCourseBaseRequested = output<void>();
  /** The user asked to load the options of `loadError` again. */
  readonly loadRetried = output<void>();
  readonly submitted = output<CreateCourseCohortRequest>();
  readonly cloneSubmitted = output<{ originCohortId: string; payload: CloneCourseCohortRequest }>();
  readonly cancelled = output<void>();

  readonly creationMode = signal<'NEW' | 'CLONE'>('NEW');

  // Clonación
  readonly selectedOriginCohortId = signal('');
  readonly originCohortSearch = signal('');
  readonly isOriginDropdownOpen = signal(false);
  readonly cohortName = signal('');
  /** Course base picked in "new" mode, kept aside while the clone mode shows the origin's one. */
  private newModeCourseBase = { id: '', search: '' };
  /** Last automatic clone name, to tell it apart from a name the user typed. */
  private lastSuggestedCloneName = '';
  private autoAssignedProfessor = false;
  readonly inheritSettings = signal(true);
  readonly settingsInheritanceMode = signal<'ALL' | 'CUSTOM'>('ALL');
  readonly inheritModality = signal(true);
  readonly inheritSchedule = signal(true);
  readonly inheritCapacity = signal(true);
  readonly inheritDescription = signal(true);
  readonly inheritColor = signal(true);
  readonly inheritTags = signal(true);
  readonly inheritVisibility = signal(true);
  readonly inheritProfessors = signal(true);
  readonly inheritSections = signal(true);
  readonly inheritRestrictions = signal(true);

  readonly modalTitle = computed(() => {
    if (this.title()) return this.title();
    this.i18n.lang();
    if (this.creationMode() === 'CLONE') return this.i18n.t('courses.cohortForm.titles.clone');
    return this.i18n.t(
      this.initialCohort() ? 'courses.cohortForm.titles.edit' : 'courses.cohortForm.titles.create',
    );
  });

  /**
   * One polite region for the whole form: the hand-made field errors, said together when they
   * change. An alert per field would interrupt on every date the person picks.
   */
  readonly errorSummary = computed(() =>
    [
      this.originCohortIdError(),
      this.courseBaseIdError(),
      this.startDateError(),
      this.endDateError(),
      this.enrollmentDeadlineError(),
      this.maxStudentsError(),
      this.canEnableAi() ? '' : this.i18n.t('courses.cohortForm.aiBlocked'),
    ]
      .filter(message => message !== '')
      .join(' '),
  );

  readonly cohortNameError = computed(() => {
    if (this.creationMode() !== 'CLONE') return '';
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    this.i18n.lang();
    return this.cohortName().trim() ? '' : this.i18n.t('courses.cohortForm.errors.cloneName');
  });

  readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return this.creationMode() === 'CLONE'
      ? [
          { id: 'basics', label: this.i18n.t('courses.cohortForm.steps.cloneBasics') },
          { id: 'schedule', label: this.i18n.t('courses.cohortForm.steps.cloneSchedule') },
        ]
      : [
          { id: 'essentials', label: this.i18n.t('courses.cohortForm.steps.essentials') },
          { id: 'details', label: this.i18n.t('courses.cohortForm.steps.details') },
        ];
  });

  /** A new course asks what is required first and keeps every optional field on step 1 (NAV-34). */
  readonly currentStep = signal(0);

  // Paso 0: Curso y Docentes
  readonly courseBaseId = signal('');
  readonly courseBaseSearch = signal('');
  readonly isCourseDropdownOpen = signal(false);
  readonly assignedProfessors = signal<ProfessorOption[]>([]);
  readonly professorSearch = signal('');
  readonly isProfDropdownOpen = signal(false);
  readonly displayName = signal('');
  /** Short description of the course, also kept in the legacy `description` key. */
  readonly description = signal('');
  readonly longDescription = signal('');
  readonly displayNameMaxLength = DISPLAY_NAME_MAX_LENGTH;
  readonly shortDescriptionMaxLength = SHORT_DESCRIPTION_MAX_LENGTH;
  readonly longDescriptionMaxLength = LONG_DESCRIPTION_MAX_LENGTH;
  /** Last descriptions copied from the selected course base, to tell them apart from user edits. */
  private lastBaseDescriptions = { short: '', long: '' };
  readonly color = signal('');
  readonly tags = signal('');
  readonly visibility = signal<'PUBLIC' | 'PRIVATE'>('PRIVATE');
  readonly gitOrganization = signal('');

  readonly todayIso = ((): string => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  })();

  // Paso 1: Período y Modalidad
  readonly startDate = signal('');
  readonly endDate = signal('');
  /** What the date fields show (dd/mm/yyyy); follows the ISO dates and keeps partial typing. */
  /** dd/mm/yyyy of the dates, for the summary. */
  readonly startDateText = computed(() => formatDisplayDate(this.startDate()));
  readonly endDateText = computed(() => formatDisplayDate(this.endDate()));
  readonly locale = computed(() => this.i18n.locale());
  /** The enrollment period and the capacity are opt-in: their fields show once checked. */
  readonly enrollmentPeriodOn = signal(false);
  readonly capacityOn = signal(false);
  /** True while the end date is the start + 4 months suggestion, so a new start moves it too. */
  private endDateSuggested = false;
  private deadlineSuggested = false;
  private endTimeSuggested = false;
  readonly modality = signal<CohortModality>('PRESENTIAL');
  readonly startTime = signal('');
  readonly endTime = signal('');
  readonly classroom = signal('');

  // Paso 2: Cupos y Matrícula
  readonly enrollmentStartDate = signal('');
  readonly maxStudents = signal('');
  readonly enrollmentDeadline = signal('');
  readonly aiEnabled = signal(true);

  readonly selectsReady = signal(false);

  readonly colorOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const current = this.color();
    const options = COHORT_COLOR_OPTIONS.map(option => ({
      ...option,
      label: this.i18n.t(option.label),
    }));
    const known = COHORT_COLOR_OPTIONS.some(option => option.value === current);
    return known || !current
      ? options
      : [
          ...options,
          {
            value: current,
            label: this.i18n.t('courses.options.color.custom', { value: current }),
          },
        ];
  });

  readonly canAddSelf = computed(() => {
    const currentUser = this.authService?.currentUser();
    if (!currentUser) return false;
    const currentId = currentUser.id;
    return !this.assignedProfessors().some(
      p => p.id === currentId || (Boolean(currentUser.email) && p.email === currentUser.email),
    );
  });

  readonly hasSubmitted = signal(false);

  readonly filteredCourseBases = computed(() => {
    const query = this.courseBaseSearch().toLowerCase().trim();
    return this.courseBases()
      .filter(
        course =>
          !query ||
          course.name.toLowerCase().includes(query) ||
          course.id.toLowerCase().includes(query),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  });

  readonly selectedCourseName = computed(() => {
    const id = this.courseBaseId();
    if (!id) return '';
    const match = this.courseBases().find(c => c.id === id);
    return match ? match.name : id;
  });

  readonly selectedCourseBase = computed(() => {
    const id = this.courseBaseId();
    if (!id) return null;
    return this.courseBases().find(c => c.id === id) ?? null;
  });

  /** Default course name, MATERIA-AÑO (e.g. INGLES-2024), used when the name is left empty. */
  readonly suggestedDisplayName = computed(() => {
    const baseName = this.selectedCourseBase()?.name.trim();
    if (!baseName) return '';
    return `${baseName}-${cohortYear(this.startDate())}`;
  });

  readonly canEnableAi = computed(() => {
    if (this.creationMode() === 'CLONE') {
      const origin = this.selectedOriginCohort();
      if (origin?.calibrationStatus && origin.calibrationStatus !== 'APPROVED') {
        return false;
      }
    }
    const courseBase = this.selectedCourseBase();
    if (courseBase?.calibrationStatus && courseBase.calibrationStatus !== 'APPROVED') {
      return false;
    }
    return true;
  });

  readonly selectedOriginCohort = computed(() => {
    const id = this.selectedOriginCohortId();
    if (!id) return null;
    return this.existingCohorts().find(c => c.id === id) ?? null;
  });

  /** Default clone name, MATERIA-AÑO with the year of the clone's start date. */
  readonly suggestedCloneName = computed(() => {
    const baseName = (
      this.cloneOriginCohort()?.courseBaseName ??
      this.selectedOriginCohort()?.courseBaseName ??
      ''
    ).trim();
    return baseName ? `${baseName}-${cohortYear(this.startDate())}` : '';
  });

  /** Name the user had when the backend reported the conflict; null when there is none. */
  private readonly conflictingName = linkedSignal<boolean, string | null>({
    source: this.nameConflict,
    computation: conflict => (conflict ? untracked(() => this.submittedName()) : null),
  });

  /** Duplicate-name error shown on the name field until the user changes the name. */
  readonly nameConflictError = computed(() => {
    const conflicting = this.conflictingName();
    if (conflicting === null || conflicting !== this.submittedName()) return '';
    this.i18n.lang();
    return this.i18n.t(errorCodeMessageKey('COURSE_COHORT_NAME_TAKEN'));
  });

  private submittedName(): string {
    return this.creationMode() === 'CLONE'
      ? this.cohortName().trim()
      : this.displayName().trim() || this.suggestedDisplayName();
  }

  readonly selectedOriginCohortName = computed(() => {
    const orig = this.selectedOriginCohort();
    if (!orig) return '';
    return this.getCohortDisplayName(orig);
  });

  readonly inheritedCourseBaseName = computed(() => {
    this.i18n.lang();
    return (
      this.selectedOriginCohort()?.courseBaseName ??
      this.selectedCourseName() ??
      this.i18n.t('courses.cohortForm.summary.notAvailable')
    );
  });

  readonly filteredOriginCohorts = computed(() => {
    const query = this.originCohortSearch().toLowerCase().trim();
    return this.existingCohorts().filter(cohort => {
      const dispName = this.getCohortDisplayName(cohort).toLowerCase();
      const baseName = (cohort.courseBaseName || '').toLowerCase();
      return !query || dispName.includes(query) || baseName.includes(query);
    });
  });

  readonly inheritedItemsSummary = computed(() => {
    this.i18n.lang();
    const keys: string[] = [];
    if (this.inheritSettings()) {
      keys.push('allSettings');
    } else {
      if (this.inheritModality()) keys.push('modality');
      if (this.inheritSchedule()) keys.push('schedule');
      if (this.inheritCapacity()) keys.push('capacity');
      if (this.inheritDescription()) keys.push('description');
      if (this.inheritColor()) keys.push('color');
      if (this.inheritTags()) keys.push('tags');
      if (this.inheritVisibility()) keys.push('visibility');
    }
    if (this.inheritProfessors()) keys.push('professors');
    if (this.inheritSections()) keys.push('sections');
    if (this.inheritRestrictions()) keys.push('restrictions');
    const items = keys.map(key => this.i18n.t(`courses.cohortForm.inheritedItems.${key}`));
    return items.length > 0
      ? items.join(', ')
      : this.i18n.t('courses.cohortForm.inheritedItems.none');
  });

  readonly filteredProfessors = computed(() => {
    const query = this.professorSearch().toLowerCase().trim();
    const assignedIds = new Set(this.assignedProfessors().map(p => p.id));
    const currentUser = this.authService?.currentUser();
    const currentUserId = currentUser?.id;
    const currentUserEmail = currentUser?.email?.toLowerCase();
    return this.professors().filter(
      prof =>
        !assignedIds.has(prof.id) &&
        (!currentUserId || prof.id !== currentUserId) &&
        (!currentUserEmail || prof.email?.toLowerCase() !== currentUserEmail) &&
        (!query ||
          prof.name.toLowerCase().includes(query) ||
          Boolean(prof.email?.toLowerCase().includes(query))),
    );
  });

  // Validaciones
  readonly originCohortIdError = computed(() => {
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    if (this.creationMode() === 'CLONE' && !this.selectedOriginCohortId()) {
      return this.i18n.t('courses.cohortForm.errors.originRequired');
    }
    return '';
  });

  readonly courseBaseIdError = computed(() => {
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    if (this.creationMode() === 'NEW' && !this.courseBaseId()) {
      return this.i18n.t('courses.cohortForm.errors.subjectRequired');
    }
    return '';
  });

  readonly startDateError = computed(() => {
    this.i18n.lang();
    const start = this.startDate().trim();
    if (start && start < this.todayIso) {
      return this.i18n.t('courses.cohortForm.errors.startBeforeToday');
    }
    if (!this.hasSubmitted() && this.currentStep() <= 1) return '';
    if (!start) return this.i18n.t('courses.cohortForm.errors.startRequired');
    return '';
  });

  readonly endDateError = computed(() => {
    const start = this.startDate().trim();
    const end = this.endDate().trim();
    this.i18n.lang();
    if (start && end && start >= end) {
      return this.i18n.t('courses.cohortForm.errors.endBeforeStart');
    }
    if (!this.hasSubmitted() && this.currentStep() <= 1) return '';
    if (!end) return this.i18n.t('courses.cohortForm.errors.endRequired');
    return '';
  });

  readonly maxStudentsError = computed(() => {
    const raw = this.maxStudents().trim();
    if (!raw) return '';
    const num = Number(raw);
    if (!Number.isInteger(num) || num <= 0) {
      return this.i18n.t('courses.cohortForm.errors.maxStudents');
    }
    return '';
  });

  readonly enrollmentDeadlineError = computed(() => {
    const deadline = this.enrollmentDeadline().trim();
    if (!deadline) return '';
    const enrollStart = this.enrollmentStartDate().trim();
    if (enrollStart && deadline < enrollStart) {
      return this.i18n.t('courses.cohortForm.errors.deadlineBeforeOpen');
    }
    const end = this.endDate().trim();
    if (end && deadline > end) {
      return this.i18n.t('courses.cohortForm.errors.deadlineAfterEnd');
    }
    return '';
  });

  constructor() {
    afterNextRender(() => this.selectsReady.set(true));

    // The submit button is at the bottom of a scrolled drawer: bring a failed save into view.
    effect(() => {
      const callout = this.requestErrorCallout()?.nativeElement as HTMLElement | undefined;
      callout?.scrollIntoView?.({ block: 'nearest' });
    });

    // Keep the clone name on MATERIA-AÑO (following the start date) until the user types another one.
    effect(() => {
      const suggested = this.suggestedCloneName();
      untracked(() => {
        const current = this.cohortName();
        if (suggested && (!current || current === this.lastSuggestedCloneName)) {
          this.cohortName.set(suggested);
        }
        this.lastSuggestedCloneName = suggested;
      });
    });

    // A new course inherits the descriptions of its course base; a field the user edited is kept.
    effect(() => {
      const base = this.selectedCourseBase();
      untracked(() => {
        if (this.creationMode() !== 'NEW' || this.initialCohort()) return;
        // Older course bases allowed longer texts; cut them to the cohort limits so none is rejected.
        const next = {
          short: (base?.shortDescription ?? '').slice(0, SHORT_DESCRIPTION_MAX_LENGTH),
          long: (base?.longDescription ?? '').slice(0, LONG_DESCRIPTION_MAX_LENGTH),
        };
        if (this.description() === this.lastBaseDescriptions.short)
          this.description.set(next.short);
        if (this.longDescription() === this.lastBaseDescriptions.long) {
          this.longDescription.set(next.long);
        }
        this.lastBaseDescriptions = next;
      });
    });

    // A taken name is fixed on the first step, so go back there to show the field error.
    effect(() => {
      if (this.nameConflict()) {
        untracked(() => this.currentStep.set(0));
      }
    });

    effect(() => {
      const cloneOrigin = this.cloneOriginCohort();
      if (cloneOrigin) {
        this.creationMode.set('CLONE');
        this.selectOriginCohort(cloneOrigin);
        return;
      }

      const cohort = this.initialCohort();
      if (cohort) {
        this.startDate.set(cohort.startDate || '');
        this.endDate.set(cohort.endDate || '');
        const match = this.courseBases().find(c => c.name === cohort.courseBaseName);
        if (match) {
          this.courseBaseId.set(match.id);
          this.courseBaseSearch.set(match.name);
        } else if (cohort.courseBaseName) {
          this.courseBaseSearch.set(cohort.courseBaseName);
        }
        const s = readCohortSettings(cohort.settings);
        this.displayName.set(s.displayName);
        this.description.set(s.shortDescription);
        this.longDescription.set(s.longDescription);
        this.color.set(s.color);
        if (s.modality) this.modality.set(s.modality);
        this.startTime.set(s.startTime);
        this.endTime.set(s.endTime);
        this.classroom.set(s.classroom);
        this.enrollmentStartDate.set(s.enrollmentStartDate);
        this.enrollmentDeadline.set(s.enrollmentDeadline);
        this.enrollmentPeriodOn.set(Boolean(s.enrollmentStartDate || s.enrollmentDeadline));
        this.maxStudents.set(s.maxStudents?.toString() ?? '');
        this.capacityOn.set(Boolean(s.maxStudents));
        this.tags.set(s.tags.join(', '));
        this.visibility.set(s.visibility);
        this.gitOrganization.set(s.gitOrganization);
      } else {
        const initialId = this.initialCourseBaseId();
        if (initialId) {
          this.courseBaseId.set(initialId);
          const match = this.courseBases().find(c => c.id === initialId);
          if (match) this.courseBaseSearch.set(match.name);
        } else if (this.courseBases().length === 1 && !this.courseBaseId()) {
          const single = this.courseBases()[0];
          this.courseBaseId.set(single.id);
          this.courseBaseSearch.set(single.name);
        }

        // A new course opens with today and the usual length; the class hours stay empty.
        if (!this.startDate()) untracked(() => this.onStartDate(this.todayIso));

        if (!this.autoAssignedProfessor) {
          const user = this.authService?.currentUser();
          if (user) {
            // The creator stays in charge of the course: a professor, or the Gestor who creates it.
            const isProfessor =
              user.role === 'teacher' || user.role?.toUpperCase().includes('PROFESSOR');
            if ((isProfessor || this.isGestor()) && this.assignedProfessors().length === 0) {
              this.addSelfAsProfessor();
            }
            this.autoAssignedProfessor = true;
          }
        }
      }
    });

    effect(() => {
      if (!this.canEnableAi()) {
        this.aiEnabled.set(false);
      }
    });
  }

  getCohortDisplayName(cohort: CourseCohortItem): string {
    return cohortDisplayName(cohort);
  }

  setCreationMode(mode: 'NEW' | 'CLONE'): void {
    const previous = this.creationMode();
    if (mode === previous) return;
    this.creationMode.set(mode);

    if (mode === 'NEW') {
      // Cloning writes the origin's course base into the shared fields; give back the one chosen here.
      this.courseBaseId.set(this.newModeCourseBase.id);
      this.courseBaseSearch.set(this.newModeCourseBase.search);
      return;
    }

    this.newModeCourseBase = { id: this.courseBaseId(), search: this.courseBaseSearch() };
    const origin = this.selectedOriginCohort() ?? this.existingCohorts()[0];
    if (origin) {
      this.selectOriginCohort(origin);
    }
  }

  toggleAllSettings(checked: boolean): void {
    this.settingsInheritanceMode.set(checked ? 'ALL' : 'CUSTOM');
    this.inheritSettings.set(checked);
    this.inheritModality.set(checked);
    this.inheritSchedule.set(checked);
    this.inheritCapacity.set(checked);
    this.inheritDescription.set(checked);
    this.inheritColor.set(checked);
    this.inheritTags.set(checked);
    this.inheritVisibility.set(checked);
  }

  setSettingInheritance(
    setting: 'modality' | 'schedule' | 'capacity' | 'description' | 'color' | 'tags' | 'visibility',
    checked: boolean,
  ): void {
    this.settingsInheritanceMode.set('CUSTOM');
    this.inheritSettings.set(false);
    switch (setting) {
      case 'modality':
        this.inheritModality.set(checked);
        break;
      case 'schedule':
        this.inheritSchedule.set(checked);
        break;
      case 'capacity':
        this.inheritCapacity.set(checked);
        break;
      case 'description':
        this.inheritDescription.set(checked);
        break;
      case 'color':
        this.inheritColor.set(checked);
        break;
      case 'tags':
        this.inheritTags.set(checked);
        break;
      case 'visibility':
        this.inheritVisibility.set(checked);
        break;
    }
  }

  /** Unchecking "all the configuration" keeps every setting checked, so the teacher only drops some. */
  onAllSettingsToggle(all: boolean): void {
    if (all) {
      this.toggleAllSettings(true);
      return;
    }
    this.settingsInheritanceMode.set('CUSTOM');
    this.inheritSettings.set(false);
  }

  setSettingsInheritanceMode(mode: 'ALL' | 'CUSTOM'): void {
    this.settingsInheritanceMode.set(mode);
    this.toggleAllSettings(mode === 'ALL');
  }

  /**
   * The start date the teacher picked. A new course starts empty; the end date follows at
   * start + DEFAULT_COHORT_LENGTH_MONTHS while it is empty or still holds that suggestion.
   */
  onStartDate(iso: string): void {
    this.startDate.set(iso);
    if (iso && (!this.endDate().trim() || this.endDateSuggested)) {
      this.endDate.set(addMonthsIso(iso, DEFAULT_COHORT_LENGTH_MONTHS));
      this.endDateSuggested = true;
    }
  }

  onEndDate(iso: string): void {
    this.endDateSuggested = false;
    this.endDate.set(iso);
  }

  /** The enrollment closes DEFAULT_RANGE_DAYS after it opens, until the teacher picks a close. */
  onEnrollmentStart(iso: string): void {
    this.enrollmentStartDate.set(iso);
    if (iso && (!this.enrollmentDeadline() || this.deadlineSuggested)) {
      this.enrollmentDeadline.set(addDaysIso(iso, DEFAULT_RANGE_DAYS));
      this.deadlineSuggested = true;
    }
  }

  /** The class ends DEFAULT_CLASS_LENGTH_HOURS after it starts, until the teacher picks an end. */
  onStartTime(time: string): void {
    this.startTime.set(time);
    if (time && (!this.endTime() || this.endTimeSuggested)) {
      this.endTime.set(addHoursTime(time, DEFAULT_CLASS_LENGTH_HOURS));
      this.endTimeSuggested = true;
    }
  }

  onEndTime(time: string): void {
    this.endTimeSuggested = false;
    this.endTime.set(time);
  }

  onEnrollmentDeadline(iso: string): void {
    this.deadlineSuggested = false;
    this.enrollmentDeadline.set(iso);
  }

  /** Unchecking drops the values, so a hidden field never reaches the request. */
  onEnrollmentPeriodToggle(on: boolean): void {
    this.enrollmentPeriodOn.set(on);
    if (on && !this.enrollmentStartDate()) this.onEnrollmentStart(this.todayIso);
    if (!on) {
      this.enrollmentStartDate.set('');
      this.enrollmentDeadline.set('');
    }
  }

  onCapacityToggle(on: boolean): void {
    this.capacityOn.set(on);
    if (!on) this.maxStudents.set('');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    const host = this.elementRef.nativeElement as HTMLElement | null;
    if (target && host && !host.contains(target)) {
      this.isCourseDropdownOpen.set(false);
      this.isProfDropdownOpen.set(false);
      this.isOriginDropdownOpen.set(false);
    }
  }

  toggleOriginDropdown(): void {
    if (!this.submitting()) {
      this.isOriginDropdownOpen.update(v => !v);
    }
  }

  onOriginCohortSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.originCohortSearch.set(val);
    this.isOriginDropdownOpen.set(true);
    if (!val) {
      this.selectedOriginCohortId.set('');
    }
  }

  selectOriginCohort(cohort: CourseCohortItem): void {
    this.selectedOriginCohortId.set(cohort.id);
    this.originCohortSearch.set(this.getCohortDisplayName(cohort));
    this.isOriginDropdownOpen.set(false);

    const match = this.courseBases().find(c => c.name === cohort.courseBaseName);
    if (match) {
      this.courseBaseId.set(match.id);
      this.courseBaseSearch.set(match.name);
    }
  }

  toggleCourseDropdown(): void {
    if (!this.submitting()) {
      this.isCourseDropdownOpen.update(v => !v);
    }
  }

  onCourseSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.courseBaseSearch.set(val);
    this.isCourseDropdownOpen.set(true);
    if (!val) {
      this.courseBaseId.set('');
    }
  }

  requestCreateCourseBase(): void {
    this.isCourseDropdownOpen.set(false);
    this.createCourseBaseRequested.emit();
  }

  selectCourseBase(course: CourseBaseResponse): void {
    this.courseBaseId.set(course.id);
    this.courseBaseSearch.set(course.name);
    this.isCourseDropdownOpen.set(false);
  }

  toggleProfDropdown(): void {
    if (!this.submitting()) {
      this.isProfDropdownOpen.update(v => !v);
    }
  }

  onProfSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.professorSearch.set(val);
    this.isProfDropdownOpen.set(true);
  }

  addProfessor(prof: ProfessorOption): void {
    if (!this.assignedProfessors().some(p => p.id === prof.id)) {
      this.assignedProfessors.update(list => [...list, prof]);
    }
    this.professorSearch.set('');
    this.isProfDropdownOpen.set(false);
  }

  addSelfAsProfessor(): void {
    const user = this.authService?.currentUser();
    if (!user) return;
    this.addProfessor({
      id: user.id,
      name:
        `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
        user.email ||
        this.i18n.t('courses.cohortForm.myUser'),
      email: user.email,
      ...(this.isGestor() ? { role: 'Gestor' } : {}),
    });
  }

  /** The logged-in user is the platform Gestor, who joins the courses it creates as GESTOR. */
  private isGestor(): boolean {
    return this.authService?.currentUser()?.role === 'gestor';
  }
  removeProfessor(profId: string): void {
    this.assignedProfessors.update(list => list.filter(p => p.id !== profId));
  }

  onVisibleToStudentsChange(visible: boolean): void {
    this.visibility.set(visible ? 'PUBLIC' : 'PRIVATE');
  }

  isStep0Valid(): boolean {
    if (this.creationMode() === 'CLONE') {
      return (
        Boolean(this.selectedOriginCohortId() && this.cohortName().trim()) && this.areDatesValid()
      );
    }
    return Boolean(this.courseBaseId()) && this.areDatesValid();
  }

  private areDatesValid(): boolean {
    const start = this.startDate().trim();
    const end = this.endDate().trim();
    return Boolean(start && start >= this.todayIso && end && start < end);
  }

  onStepClick(index: number): void {
    if (index === this.currentStep()) return;
    if (index > this.currentStep() && !this.isStep0Valid()) {
      this.hasSubmitted.set(true);
      this.currentStep.set(0);
      return;
    }
    this.currentStep.set(index);
  }

  onCancelOrBack(): void {
    if (this.currentStep() === 0) {
      this.cancelled.emit();
    } else {
      this.currentStep.update(s => s - 1);
    }
  }

  nextStep(): void {
    if (!this.validateCurrentStep()) {
      return;
    }
    this.currentStep.set(1);
  }

  private validateCurrentStep(): boolean {
    if (this.currentStep() === 0) {
      if (!this.isStep0Valid()) {
        this.hasSubmitted.set(true);
        return false;
      }
    } else if (this.currentStep() === 1) {
      if (!this.areDatesValid()) {
        this.hasSubmitted.set(true);
        return false;
      }
    }
    return true;
  }

  submit(event: SubmitEvent): void {
    event.preventDefault();
    // Enter on the first step moves on instead of creating, like the footer.
    if (this.currentStep() === 0) {
      this.nextStep();
      return;
    }
    this.hasSubmitted.set(true);

    if (this.creationMode() === 'CLONE') {
      if (!this.selectedOriginCohortId()) {
        this.currentStep.set(0);
        return;
      }
      if (!this.cohortName().trim()) {
        this.currentStep.set(0);
        return;
      }
      if (this.startDateError() || this.endDateError()) {
        this.currentStep.set(0);
        return;
      }

      const assigned = this.assignedProfessors();
      const selfId = this.authService?.currentUser()?.id;
      const profsList =
        assigned.length > 0
          ? assigned.map(p => ({
              professorId: p.id,
              role:
                p.id === selfId && this.isGestor() ? ('GESTOR' as const) : ('PROFESSOR' as const),
            }))
          : undefined;
      const gitOrg = this.gitOrganization().trim() || undefined;

      this.cloneSubmitted.emit({
        originCohortId: this.selectedOriginCohortId(),
        payload: {
          startDate: this.startDate().trim(),
          endDate: this.endDate().trim(),
          name: this.cohortName().trim(),
          ...(gitOrg ? { organization: gitOrg, gitOrganization: gitOrg } : {}),
          inheritSettings: this.inheritSettings(),
          inheritModality: this.inheritModality(),
          inheritSchedule: this.inheritSchedule(),
          inheritCapacity: this.inheritCapacity(),
          inheritDescription: this.inheritDescription(),
          inheritColor: this.inheritColor(),
          inheritTags: this.inheritTags(),
          inheritVisibility: this.inheritVisibility(),
          inheritProfessors: this.inheritProfessors(),
          inheritSections: this.inheritSections(),
          inheritRestrictions: this.inheritRestrictions(),
          ...(profsList ? { professors: profsList } : {}),
        },
      });
      return;
    }

    if (!this.courseBaseId()) {
      this.currentStep.set(0);
      return;
    }

    if (this.startDateError() || this.endDateError()) {
      this.currentStep.set(0);
      return;
    }

    if (this.maxStudentsError() || this.enrollmentDeadlineError()) {
      this.currentStep.set(1);
      return;
    }

    const assigned = this.assignedProfessors();
    const primaryProfId = assigned.length > 0 ? assigned[0].id : undefined;
    const allProfIds = assigned.length > 0 ? assigned.map(p => p.id) : undefined;
    const deadline = this.enrollmentDeadline().trim() || undefined;
    const enrollStart = this.enrollmentStartDate().trim() || undefined;
    const classroomVal = this.classroom().trim() || undefined;
    const startT = this.startTime().trim() || undefined;
    const endT = this.endTime().trim() || undefined;
    const descVal = this.description().trim() || undefined;
    const longDescVal = this.longDescription().trim() || undefined;
    const colorVal = this.color() || undefined;
    const visVal = this.visibility() || undefined;
    const enteredDisplayName = this.displayName().trim();
    const dispNameVal = enteredDisplayName || this.suggestedDisplayName() || undefined;
    const gitOrg = this.gitOrganization().trim() || undefined;
    const tagsList = this.tags()
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const maxStudentsNum = this.maxStudents().trim()
      ? Number(this.maxStudents().trim())
      : undefined;
    const profsList = assigned.map(p => ({
      id: p.id,
      name: p.name,
      email: p.email,
      role: p.role ?? 'Profesor',
    }));
    const settingsPayload: Record<string, unknown> = {
      modality: this.modality(),
      ...(dispNameVal ? { displayName: dispNameVal } : {}),
      ...(descVal ? { description: descVal, shortDescription: descVal } : {}),
      ...(longDescVal ? { longDescription: longDescVal } : {}),
      ...(colorVal ? { color: colorVal } : {}),
      ...(visVal ? { visibility: visVal } : {}),
      ...(tagsList.length > 0 ? { tags: tagsList } : {}),
      ...(gitOrg ? { gitOrganization: gitOrg } : {}),
      ...(startT ? { startTime: startT } : {}),
      ...(endT ? { endTime: endT } : {}),
      ...(classroomVal ? { classroom: classroomVal } : {}),
      ...(maxStudentsNum ? { maxStudents: maxStudentsNum } : {}),
      ...(enrollStart ? { enrollmentStartDate: enrollStart } : {}),
      ...(deadline ? { enrollmentDeadline: deadline } : {}),
      ...(profsList.length > 0 ? { professors: profsList } : {}),
    };

    this.submitted.emit({
      courseBaseId: this.courseBaseId(),
      startDate: this.startDate().trim(),
      endDate: this.endDate().trim(),
      ...(gitOrg ? { organization: gitOrg } : {}),
      ...(primaryProfId ? { professorId: primaryProfId } : {}),
      ...(allProfIds ? { professorIds: allProfIds } : {}),
      settings: settingsPayload,
      aiEnabled: this.aiEnabled(),
    });
  }
}
