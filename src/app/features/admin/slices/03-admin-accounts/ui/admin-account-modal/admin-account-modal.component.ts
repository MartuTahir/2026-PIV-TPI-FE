import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import { GrantAdminRoleRequest } from '../../data-access/admin-account.models';

/**
 * Modal form for assigning the ADMIN role to a platform user (HU03 CA1).
 */
@Component({
  selector: 'app-admin-account-modal',
  standalone: true,
  imports: [GenericModal, GenericButton, GenericCallout, ReactiveFormsModule],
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
    userId: ['', [Validators.required, Validators.minLength(3)]],
    username: ['', [Validators.required, Validators.minLength(3)]],
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
  });

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const request: GrantAdminRoleRequest = {
      userId: raw.userId.trim(),
      username: raw.username.trim(),
      fullName: raw.fullName.trim(),
      email: raw.email.trim(),
    };

    this.errorMessage.set(null);
    this.submitted.emit(request);
  }

  onClose(): void {
    this.form.reset();
    this.errorMessage.set(null);
    this.closed.emit();
  }

  setError(message: string): void {
    this.errorMessage.set(message);
  }
}
