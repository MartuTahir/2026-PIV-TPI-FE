import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  AttendanceStatus,
  RESERVED_NEXT_STUDENT_KEYS,
} from '../../../data-access/attendance/attendance.models';

/**
 * Shows the key that moves to the next student in the manual list and lets the professor change
 * it: press the button, then the key to use.
 */
@Component({
  selector: 'app-attendance-next-key',
  standalone: true,
  imports: [GenericButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="next-key">
      <generic-button
        variant="secondary"
        size="sm"
        [disabled]="disabled()"
        (click)="toggleCapture()"
        (keydown)="onCaptureKey($event)"
      >
        {{
          (capturing()
            ? 'courses.attendance.manual.nextKey.waiting'
            : 'courses.attendance.manual.nextKey.change'
          ) | t: { key: keyLabel() }
        }}
      </generic-button>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </div>
  `,
  styles: `
    .next-key {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .error {
      margin: 0;
      color: var(--accent-danger);
    }
  `,
})
export class AttendanceNextKeyComponent {
  private readonly i18n = inject(I18nPort);

  /** `KeyboardEvent.key` value that moves to the next student. */
  readonly key = input.required<string>();
  readonly disabled = input<boolean>(false);
  /** Statuses whose letters the key cannot take. */
  readonly statuses = input<AttendanceStatus[]>([]);

  /** The professor picked a new key. */
  readonly keyChange = output<string>();

  protected readonly capturing = signal(false);
  protected readonly error = signal('');

  /** Readable name of the key. */
  protected readonly keyLabel = computed(() => {
    const key = this.key();
    const named = `courses.attendance.manual.keys.${key}`;
    if (this.i18n.has(named)) return this.i18n.t(named);
    return key === ' ' ? this.i18n.t('courses.attendance.manual.keys.Space') : key.toUpperCase();
  });

  protected toggleCapture(): void {
    this.error.set('');
    this.capturing.update(value => !value);
  }

  protected onCaptureKey(event: KeyboardEvent): void {
    if (!this.capturing()) return;
    event.preventDefault();
    event.stopPropagation();

    if (event.key === 'Escape') {
      this.capturing.set(false);
      return;
    }
    if (RESERVED_NEXT_STUDENT_KEYS.includes(event.key)) {
      this.error.set(this.i18n.t('courses.attendance.manual.nextKey.reserved'));
      return;
    }
    const usedByStatus = this.statuses().some(
      status => status.letter.toUpperCase() === event.key.toUpperCase(),
    );
    if (usedByStatus) {
      this.error.set(this.i18n.t('courses.attendance.manual.nextKey.usedByStatus'));
      return;
    }
    this.error.set('');
    this.capturing.set(false);
    this.keyChange.emit(event.key);
  }
}
