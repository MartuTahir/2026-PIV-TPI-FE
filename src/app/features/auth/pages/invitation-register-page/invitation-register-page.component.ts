import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import {
  GenericAvatar,
  GenericButton,
  GenericImportButton,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import { allowedDomainsOf, invitationErrorMessage } from '../../data-access/invitation-errors';
import { InvitationService } from '../../data-access/invitation.service';
import { AuthShell } from '../../ui/auth-shell/auth-shell';
import { PasswordStrength } from '../../ui/password-strength/password-strength';
import { TermsAcceptanceComponent } from '../../ui/terms-acceptance/terms-acceptance.component';

/** Mirrors PasswordPolicy.MIN_CHARACTERS in users-service — keep both in sync. */
const PASSWORD_VALIDATORS = [
  Validators.required,
  Validators.minLength(12),
  Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/),
];

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

function passwordsMatch(group: {
  value: { password: string; confirmPassword: string };
}): ValidationErrors | null {
  return group.value.password.trim() === group.value.confirmPassword.trim()
    ? null
    : { mismatch: true };
}

/**
 * Registration step of the invitation flow.
 *
 * The email is fixed to the one that received the invitation (read-only) and
 * the optional picture is uploaded to object storage through a presigned url
 * bound to the invitation token before the account exists.
 */
@Component({
  selector: 'app-invitation-register-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    AuthShell,
    GenericAvatar,
    GenericButton,
    GenericImportButton,
    GenericInput,
    GenericSpinner,
    TPipe,
    PasswordStrength,
    TermsAcceptanceComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invitation-register-page.component.html',
  styleUrl: './invitation-register-page.component.css',
})
export class InvitationRegisterPageComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly flow = inject(InvitationFlowState);
  private readonly invitationService = inject(InvitationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nPort);

  protected readonly peek = this.flow.peek;
  protected readonly email = computed(() => this.peek()?.email ?? '');
  protected readonly courseName = computed(() => this.peek()?.courseName ?? '');
  protected readonly subtitle = computed(() => {
    this.i18n.lang();
    const courseName = this.courseName();
    return courseName
      ? this.i18n.t('invitation.register.courseSubtitle', { courseName })
      : this.i18n.t('invitation.register.subtitle');
  });

  protected readonly loading = signal(false);
  protected readonly uploadingPhoto = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly photoError = signal<string | null>(null);
  protected readonly photoPreview = signal<string | null>(null);
  protected readonly avatarKey = signal<string | null>(null);
  /** `versionCode` the shared terms widget resolved; null while it is unknown/unavailable. */
  protected readonly termsVersion = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group(
    {
      firstNames: ['', Validators.required],
      lastNames: ['', Validators.required],
      legajo: ['', Validators.required],
      password: ['', PASSWORD_VALIDATORS],
      confirmPassword: ['', Validators.required],
      acceptTerms: [false, Validators.requiredTrue],
    },
    { validators: passwordsMatch },
  );

  ngOnInit(): void {
    if (!this.flow.token() || !this.peek()) {
      void this.router.navigateByUrl('/invitation');
    }
  }

  ngOnDestroy(): void {
    const preview = this.photoPreview();
    if (preview) {
      URL.revokeObjectURL(preview);
    }
  }

  /** Client-side checks are UX only; users-service is the authority. */
  onPhotoSelected(files: File[]): void {
    const file = files[0];
    if (!file || this.uploadingPhoto()) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      this.photoError.set(this.i18n.t('invitation.register.invalidPhotoType'));
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      this.photoError.set(this.i18n.t('invitation.register.photoTooLarge'));
      return;
    }

    const token = this.flow.token();
    if (!token) {
      void this.router.navigateByUrl('/invitation');
      return;
    }

    this.photoError.set(null);
    this.uploadingPhoto.set(true);
    this.invitationService
      .uploadAvatar(token, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: key => {
          const previous = this.photoPreview();
          if (previous) URL.revokeObjectURL(previous);
          this.avatarKey.set(key);
          this.photoPreview.set(URL.createObjectURL(file));
          this.uploadingPhoto.set(false);
        },
        error: () => {
          this.uploadingPhoto.set(false);
          this.photoError.set(this.i18n.t('invitation.register.photoUploadFailed'));
        },
      });
  }

  removePhoto(): void {
    const preview = this.photoPreview();
    if (preview) URL.revokeObjectURL(preview);
    this.photoPreview.set(null);
    this.avatarKey.set(null);
    this.photoError.set(null);
  }

  submit(): void {
    const token = this.flow.token();
    if (!token) {
      void this.router.navigateByUrl('/invitation');
      return;
    }

    const termsVersion = this.termsVersion();
    if (!termsVersion) {
      this.errorMessage.set(this.i18n.t('invitation.register.currentTermsLoadFailed'));
      return;
    }

    this.form.controls.password.setValue(this.form.controls.password.value.trim());
    this.form.controls.confirmPassword.setValue(this.form.controls.confirmPassword.value.trim());
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.loading.set(true);

    const raw = this.form.getRawValue();
    const avatarKey = this.avatarKey();
    this.invitationService
      .register({
        token,
        firstNames: raw.firstNames.trim(),
        lastNames: raw.lastNames.trim(),
        legajo: raw.legajo.trim(),
        password: raw.password,
        termsVersion,
        ...(avatarKey ? { avatarKey } : {}),
      })
      .subscribe({
        next: response => {
          this.loading.set(false);
          void this.router.navigateByUrl(
            response.status === 'READY_FOR_CODE' ? '/invitation/redeem' : '/invitation/verify',
          );
        },
        error: (error: unknown) => {
          this.loading.set(false);
          const allowedDomains = allowedDomainsOf(error);
          this.errorMessage.set(
            allowedDomains.length > 0
              ? this.i18n.t('invitation.register.emailNotWhitelisted', {
                  domains: allowedDomains.join(', '),
                })
              : invitationErrorMessage(error, this.i18n.t('invitation.register.submitFailed')),
          );
        },
      });
  }
}
