import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { isLoginChallenge } from '../../../../core/models/auth.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { OtpInput } from '../../ui/otp-input/otp-input';
import { GenericButton, GenericInput, GenericModal } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

type Step = 'confirm' | 'code';

/** Account the dialog deletes. */
export interface UserDeleteTarget {
  readonly id: string;
  readonly email: string;
  readonly name: string;
}

/**
 * Small modal that deletes a user in two steps: the admin re-enters their password and the target's
 * email, then the emailed verification code. Emits `deleted` once the account is gone.
 */
@Component({
  selector: 'app-user-delete-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    OtpInput,
    GenericButton,
    GenericInput,
    GenericModal,
    OverlayFocusDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './user-delete-dialog.component.html',
  styleUrl: './user-delete-dialog.component.css',
})
export class UserDeleteDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminUsersService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly user = input.required<UserDeleteTarget>();
  readonly deleted = output();
  readonly closed = output();

  protected readonly me = toSignal(this.authService.me().pipe(catchError(() => of(null))), {
    initialValue: null,
  });

  protected readonly step = signal<Step>('confirm');
  protected readonly confirmForm = this.fb.nonNullable.group({
    password: ['', Validators.required],
    usernameConfirmation: ['', Validators.required],
  });
  private readonly typedEmail = toSignal(
    this.confirmForm.controls.usernameConfirmation.valueChanges,
    {
      initialValue: '',
    },
  );
  protected readonly confirmationMatches = computed(
    () => this.typedEmail().trim().toLowerCase() === this.user().email.toLowerCase(),
  );
  protected readonly code = signal('');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  // Step 1 re-authenticates the admin and, as a side effect of the normal
  // login endpoint, emails a fresh 6-digit code — the same mechanism as a
  // regular login 2FA challenge, just used here to prove "it's really you"
  // right before an irreversible action.
  requestCode(): void {
    if (this.confirmForm.invalid || !this.confirmationMatches() || this.loading()) {
      this.confirmForm.markAllAsTouched();
      return;
    }
    const adminEmail = this.me()?.email;
    if (!adminEmail) {
      this.errorMessage.set('No pudimos identificar tu cuenta. Recargá la página.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.authService
      .login({
        email: adminEmail,
        password: this.confirmForm.controls.password.value,
        forceChallenge: true,
      })
      .subscribe({
        next: response => {
          this.loading.set(false);
          // A session instead of a challenge means no code was sent: never ask for one.
          if (!isLoginChallenge(response)) {
            this.errorMessage.set('No pudimos enviar el código de verificación.');
            return;
          }
          this.step.set('code');
        },
        error: (error: unknown) => {
          this.loading.set(false);
          if (error instanceof ApiError && error.slug === 'invalid-credentials') {
            this.errorMessage.set('Tu contraseña actual es incorrecta.');
          } else if (error instanceof ApiError && error.slug === 'too-many-attempts') {
            this.errorMessage.set('Demasiados intentos. Probá de nuevo en un rato.');
          } else {
            this.errorMessage.set('No pudimos enviar el código de verificación.');
          }
        },
      });
  }

  confirmDelete(): void {
    if (this.code().length !== 6 || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.adminService
      .deleteUser(this.user().id, {
        password: this.confirmForm.controls.password.value,
        twoFactorCode: this.code(),
        usernameConfirmation: this.confirmForm.controls.usernameConfirmation.value,
      })
      .subscribe({
        next: () => {
          this.loading.set(false);
          this.toast.success('Usuario eliminado');
          this.deleted.emit();
        },
        error: (error: unknown) => {
          this.loading.set(false);
          if (error instanceof ApiError && error.slug === 'invalid-code') {
            this.errorMessage.set('El código de verificación es incorrecto o venció.');
          } else if (error instanceof ApiError && error.slug === 'last-admin') {
            this.errorMessage.set('No se puede eliminar al último administrador.');
          } else if (error instanceof ApiError) {
            this.errorMessage.set(error.message);
          } else {
            this.errorMessage.set('No pudimos eliminar el usuario. Probá de nuevo.');
          }
        },
      });
  }
}
