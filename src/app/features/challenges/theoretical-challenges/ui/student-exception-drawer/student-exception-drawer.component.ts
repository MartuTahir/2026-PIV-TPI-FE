import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDateTimeField,
  GenericDrawer,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import {
  StudentException,
  StudentExceptionFailure,
  StudentExceptionRequest,
  STUDENT_EXCEPTION_NOTE_MAX_LENGTH,
  allowedRetriesOf,
  instantOfLocalDateTime,
  localDateTimeOf,
  studentExceptionProblem,
} from '../../../../roadmap/data-access/student-exceptions/student-exception.models';

/**
 * Drawer where the professor reopens a challenge for one student: their own closing instant, extra
 * attempts and a note. It only shows and checks the values; the page saves, removes and reports
 * the backend's answer. An exception that already exists is edited in place and can be removed.
 */
@Component({
  selector: 'app-student-exception-drawer',
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericDateTimeField,
    GenericDrawer,
    GenericInput,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './student-exception-drawer.component.html',
  styleUrl: './student-exception-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentExceptionDrawerComponent {
  /** Name of the student the exception is for; empty when the drawer reopens a batch of students. */
  readonly studentName = input<string>('');
  /** Names of the students a batch reopening is for; empty for one student. */
  readonly batchNames = input<readonly string[]>([]);
  /** The exception the student already has on this node, or null to create one. */
  readonly current = input<StudentException | null>(null);
  readonly saving = input(false);
  /** Why the last save was refused, or null. */
  readonly failure = input<StudentExceptionFailure | null>(null);

  /** A batch writes the same values to every listed student; no current exception is edited then. */
  readonly isBatch = computed(() => this.batchNames().length > 0);

  /** Values the professor sees; they start from the current exception when there is one. */
  readonly until = linkedSignal(() => localDateTimeOf(this.current()?.availableUntil ?? null));
  readonly retries = linkedSignal(() => this.current()?.allowedRetries?.toString() ?? '');
  readonly note = linkedSignal(() => this.current()?.note ?? '');
  /** Errors are shown once the professor tries to save, not while typing. */
  readonly submitted = signal(false);

  readonly noteMaxLength = STUDENT_EXCEPTION_NOTE_MAX_LENGTH;

  /** The request the values make; the page sends it as it is. */
  readonly request = computed<StudentExceptionRequest>(() => ({
    availableUntil: instantOfLocalDateTime(this.until()),
    allowedRetries: allowedRetriesOf(this.retries()),
    note: this.note().trim() || null,
  }));

  readonly problem = computed(() => studentExceptionProblem(this.request()));
  /** The problem to show, once the professor tried to save. */
  readonly shownProblem = computed(() => (this.submitted() ? this.problem() : ''));
  readonly untilError = computed(() =>
    this.shownProblem() === 'pastDate' ? 'studentException.validation.pastDate' : '',
  );
  readonly retriesError = computed(() =>
    this.shownProblem() === 'negativeRetries' ? 'studentException.validation.negativeRetries' : '',
  );
  readonly noteError = computed(() =>
    this.shownProblem() === 'note' ? 'studentException.validation.note' : '',
  );

  /** Emitted with the values the professor saved, when they are valid. */
  readonly saved = output<StudentExceptionRequest>();
  /** The professor asked to remove the exception the student has. */
  readonly removed = output<void>();
  readonly closed = output<void>();

  /** Saves the values, or shows what is wrong with them. */
  save(): void {
    this.submitted.set(true);
    if (this.problem() || this.saving()) return;
    this.saved.emit(this.request());
  }
}
