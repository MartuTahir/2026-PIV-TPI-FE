import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { GenericButton, GenericCallout, GenericDrawer } from '@2026-p4-fe/ui';

import { GrantAdminRoleRequest } from '../../data-access/admin-account.models';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

/** users-service account ids are UUIDs; anything else is a 400 `validation`. */
const UUID_PATTERN =
  /^\s*[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\s*$/;

/**
 * Modal form for assigning the ADMIN role to a platform user (HU03 CA1).
 * Identifies the target user in Tema 01 by their ID.
 */
@Component({
  selector: 'app-admin-account-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericDrawer,
    GenericButton,
    GenericCallout,
    ReactiveFormsModule,
  ],
  templateUrl: './admin-account-modal.component.html',
  styleUrl: './admin-account-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAccountModalComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  /**
   * Modal visibility state.
   */
  readonly open = input<boolean>(false);

  /**
   * True while the role change is in flight.
   */
  readonly submitting = input<boolean>(false);

  /**
   * Emitted when user cancels or dismisses the modal.
   */
  readonly closed = output<void>();

  /**
   * Emitted with form payload on valid submission.
   */
  readonly submitted = output<GrantAdminRoleRequest>();

  /**
   * Submission error message if any.
   */
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.group({
    userId: ['', [Validators.required, Validators.pattern(UUID_PATTERN)]],
  });

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const request: GrantAdminRoleRequest = {
      userId: raw.userId.trim(),
    };

    this.errorMessage.set(null);
    this.submitted.emit(request);
  }

  onClose(): void {
    this.reset();
    this.closed.emit();
  }

  reset(): void {
    this.form.reset();
    this.errorMessage.set(null);
  }

  setError(message: string): void {
    this.errorMessage.set(message);
  }
}
