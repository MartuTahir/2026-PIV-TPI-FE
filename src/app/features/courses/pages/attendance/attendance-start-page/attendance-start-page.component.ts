import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericInput,
  GenericModal,
  GenericRadioGroup,
  GenericRadioOption,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { attendanceErrorMessage } from '../../../data-access/attendance/attendance-errors';
import {
  AttendanceClass,
  AttendanceMethod,
  MAX_ATTENDANCE_LABEL_LENGTH,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { COURSES_HELP_TOPICS } from '../../../help-topics';

/** Today as `YYYY-MM-DD` in the local calendar of the browser. */
function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Start of the attendance module: choose how to take attendance and see the cohort template. */
@Component({
  selector: 'app-attendance-start-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericInput,
    GenericModal,
    GenericRadioGroup,
    OverlayFocusDirective,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="start">
      <h2 class="method-title">{{ 'courses.attendance.start.methodTitle' | t }}</h2>

      @if (errorMessage()) {
        <generic-callout tone="danger" [title]="'courses.attendance.start.errorTitle' | t">
          <p>{{ errorMessage() }}</p>
        </generic-callout>
      }

      <div class="method-cards">
        <generic-card padding="md">
          <h2>{{ 'courses.attendance.start.manual.title' | t }}</h2>
          <p>{{ 'courses.attendance.start.manual.body' | t }}</p>
          <generic-button
            variant="primary"
            [disabled]="!canWrite() || isOpening()"
            (click)="openList('MANUAL')"
          >
            {{
              (isOpening()
                ? 'courses.attendance.start.manual.opening'
                : 'courses.attendance.start.manual.action'
              ) | t
            }}
          </generic-button>
        </generic-card>

        <generic-card padding="md">
          <div class="title-row">
            <h2>{{ 'courses.attendance.start.qr.title' | t }}</h2>
            <app-help-hint [topic]="help.qrAttendance" />
          </div>
          <p>{{ 'courses.attendance.start.qr.body' | t }}</p>
          <generic-button
            variant="secondary"
            [disabled]="!canWrite() || isOpening()"
            (click)="openList('QR')"
          >
            {{
              (isOpening()
                ? 'courses.attendance.start.qr.opening'
                : 'courses.attendance.start.qr.action'
              ) | t
            }}
          </generic-button>
        </generic-card>
      </div>
    </div>

    <generic-modal
      appOverlayFocus
      size="sm"
      [open]="existingClasses().length > 0"
      [title]="'courses.attendance.start.existing.title' | t"
      [closeLabel]="'courses.common.close' | t"
      (closed)="dismissExisting()"
    >
      @if (existingError()) {
        <generic-callout tone="danger" [title]="'courses.attendance.start.errorTitle' | t">
          <p>{{ existingError() }}</p>
        </generic-callout>
      }
      <p>{{ 'courses.attendance.start.existing.body' | t }}</p>
      @if (existingOptions().length > 1) {
        <generic-radio-group
          name="existing-class"
          [label]="'courses.attendance.start.existing.pick' | t"
          [options]="existingOptions()"
          [value]="selectedExistingId()"
          (valueChange)="selectedExistingId.set($event)"
        />
      }
      <generic-input
        [label]="'courses.attendance.start.existing.labelField' | t"
        [hint]="'courses.attendance.start.existing.labelHint' | t"
        [maxlength]="maxLabelLength"
        [(value)]="newLabel"
      />
      <div class="modal-actions">
        <generic-button variant="secondary" cdkFocusInitial (click)="continueExisting()">
          {{ 'courses.attendance.start.existing.continue' | t }}
        </generic-button>
        <generic-button variant="primary" [disabled]="isOpening()" (click)="createAnother()">
          {{ 'courses.attendance.start.existing.createAnother' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .start {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
    }

    .method-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
      gap: 1rem;
    }

    h2 {
      margin: 0 0 0.5rem;
      font-size: 1.05rem;
      color: var(--tpi-text);
    }

    .title-row {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: var(--space-1);
      min-width: 0;
      margin-bottom: 0.5rem;
    }

    .title-row h2 {
      margin: 0;
    }

    .method-title {
      margin: 0;
    }

    /* The button gets room from the text above it. */
    .method-cards generic-button {
      display: inline-block;
      margin-top: 1rem;
    }

    /* Both buttons stay on one line; the text shrinks with the width of the dialog. */
    .modal-actions {
      display: flex;
      flex-wrap: nowrap;
      gap: 0.5rem;
      margin-top: 1rem;
      container-type: inline-size;
    }

    .modal-actions generic-button {
      flex: 1 1 0;
      min-width: 0;
    }

    .modal-actions ::ng-deep .tpi-btn {
      width: 100%;
      justify-content: center;
      padding-inline: 0.5rem;
      font-size: clamp(0.7rem, 3.6cqi, 0.9rem);
      white-space: nowrap;
    }
  `,
})
export class AttendanceStartPageComponent {
  private readonly service = inject(AttendanceService);
  private readonly facade = inject(CohortContextFacade);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly cohortId = input<string>();

  protected readonly canWrite = this.facade.canWrite;
  protected readonly maxLabelLength = MAX_ATTENDANCE_LABEL_LENGTH;
  /** Help of the QR attendance, beside the title of its card. */
  protected readonly help = COURSES_HELP_TOPICS;
  protected readonly isOpening = signal(false);
  protected readonly errorMessage = signal('');
  /** Classes the cohort already has today; the dialog shows while there are any. */
  protected readonly existingClasses = signal<AttendanceClass[]>([]);
  protected readonly newLabel = signal('');
  /** Failure of "Crear clase" while the dialog is open: it is told inside the dialog. */
  protected readonly existingError = signal('');
  /** Class of today "Usar la existente" opens; the latest one unless the professor picks another. */
  protected readonly selectedExistingId = signal<string | undefined>(undefined);
  /** Today's classes to pick from when there is more than one, named by label or by order. */
  protected readonly existingOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return this.existingClasses().map((item, index) => {
      return {
        value: item.id,
        label:
          filledText(item.label) ??
          this.i18n.t('courses.attendance.start.existing.classNumber', { n: index + 1 }),
        description: this.i18n.t(
          item.status === 'CLOSED'
            ? 'courses.attendance.start.existing.closed'
            : 'courses.attendance.start.existing.open',
        ),
      };
    });
  });
  /** Way of taking attendance the professor is opening a class for. */
  private pendingMethod: AttendanceMethod = 'MANUAL';

  protected readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);

  /** Opens today's class: asks before creating a second one of the same kind for the same date. */
  protected openList(method: AttendanceMethod): void {
    const cohortId = this.activeCohortId();
    if (!cohortId || this.isOpening()) return;
    this.pendingMethod = method;
    this.isOpening.set(true);
    this.errorMessage.set('');

    this.service.classesOfDay(cohortId, todayIso()).subscribe({
      next: allClasses => {
        const classes = allClasses.filter(item => item.method === method);
        if (classes.length > 0) {
          this.existingError.set('');
          this.selectedExistingId.set(classes[classes.length - 1].id);
          this.existingClasses.set(classes);
          this.isOpening.set(false);
        } else {
          this.createClass(cohortId, '');
        }
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected continueExisting(): void {
    const existing = this.existingClasses();
    const chosen =
      existing.find(item => item.id === this.selectedExistingId()) ?? existing[existing.length - 1];
    this.existingClasses.set([]);
    if (chosen) this.goToList(chosen);
  }

  protected createAnother(): void {
    const cohortId = this.activeCohortId();
    if (!cohortId) return;
    this.isOpening.set(true);
    this.existingError.set('');
    this.createClass(cohortId, this.newLabel().trim());
  }

  protected dismissExisting(): void {
    this.existingClasses.set([]);
    this.existingError.set('');
  }

  private createClass(cohortId: string, typedLabel: string): void {
    // A class taken with the QR is marked "QR" in the history unless the professor wrote a note.
    const label = typedLabel || (this.pendingMethod === 'QR' ? 'QR' : '');
    this.service
      .createClass(cohortId, { method: this.pendingMethod, ...(label ? { label } : {}) })
      .subscribe({
        next: created => {
          this.existingClasses.set([]);
          this.newLabel.set('');
          this.goToList(created);
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  private goToList(target: AttendanceClass): void {
    this.isOpening.set(false);
    const base = ['/courses', this.activeCohortId(), 'attendance'];
    if (target.method === 'QR') {
      void this.router.navigate([...base, 'qr', target.id]);
    } else {
      void this.router.navigate([...base, 'manual'], { queryParams: { classId: target.id } });
    }
  }

  private fail(error: unknown): void {
    this.isOpening.set(false);
    const message = attendanceErrorMessage(error, this.i18n);
    // With the dialog open the page callout would be painted behind it.
    if (this.existingClasses().length > 0) {
      this.existingError.set(message);
      return;
    }
    this.errorMessage.set(message);
  }
}

/** The text without the spaces around it, or undefined when nothing is left. */
function filledText(text: string | null | undefined): string | undefined {
  const trimmed = text?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}
