import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericAvatar,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericImportButton,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { authScopedPath } from '../../../../core/auth/auth-navigation.util';
import { OrganizationContextService } from '../../../../core/organization/organization-context.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/interceptors/auth.interceptor';
import { PasswordStrength } from '../../ui/password-strength/password-strength';
import { ApiError } from '../../../../core/models/problem-details.model';
import { AuthShell } from '../../ui/auth-shell/auth-shell';
import { consumeInvitationToken } from '../../data-access/invitation-token';
import {
  StaffInvitationPeek,
  StaffInvitationService,
} from '../../data-access/staff-invitation.service';
import { TermsAcceptanceComponent } from '../../ui/terms-acceptance/terms-acceptance.component';

type InvitationState = 'confirm' | 'loading' | 'register' | 'otp' | 'login' | 'signIn' | 'error';

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
/** Error types of a photo the server refused at registration: the image, or its missing upload. */
const PHOTO_REJECTIONS = ['invalid-avatar', 'avatar-not-uploaded'];

function passwordsMatch(group: {
  value: { password: string; passwordConfirmation: string };
}): ValidationErrors | null {
  return group.value.password.trim() === group.value.passwordConfirmation.trim()
    ? null
    : { mismatch: true };
}

/**
 * No connection, too many requests or a server failure: the invitation itself may still be
 * fine, so the person can retry the same step instead of being told the link is invalid.
 */
function isTransientFailure(error: unknown): boolean {
  const status = httpStatusOf(error);
  return status === 0 || status === 429 || (status !== null && status >= 500);
}

@Component({
  selector: 'app-staff-invitation-page',
  standalone: true,
  imports: [
    AuthShell,
    ReactiveFormsModule,
    RouterLink,
    GenericAvatar,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericImportButton,
    GenericInput,
    GenericSpinner,
    TPipe,
    PasswordStrength,
    TermsAcceptanceComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './staff-invitation.component.html',
  styleUrl: './staff-invitation.component.css',
})
export class StaffInvitationComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly organizationContext = inject(OrganizationContextService);
  protected readonly loginUrl = computed(() => {
    const organizationSlug = this.organizationContext.slug();
    return organizationSlug
      ? `/o/${encodeURIComponent(organizationSlug)}/login`
      : authScopedPath(this.router, 'login');
  });
  private readonly location = inject(Location);
  private readonly fb = inject(FormBuilder);
  private readonly invitationService = inject(StaffInvitationService);
  private readonly authService = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly title = inject(Title);
  private readonly destroyRef = inject(DestroyRef);
  /** `versionCode` the shared terms widget resolved; null while it is unknown/unavailable. */
  protected readonly termsVersion = signal<string | null>(null);

  protected readonly token = consumeInvitationToken(this.route.snapshot.fragment, () =>
    this.location.replaceState(this.location.path()),
  );
  protected readonly state = signal<InvitationState>(this.token ? 'confirm' : 'error');
  protected readonly message = signal('');
  protected readonly invitation = signal<StaffInvitationPeek | null>(null);
  protected readonly busy = signal(false);
  /** A lost verification response may arrive after the account was already activated. */
  protected readonly verificationUncertain = signal(false);
  /** The new code could not be asked for (no connection, server failure): not the generic answer. */
  protected readonly resendFailed = signal(false);
  protected readonly form = this.fb.nonNullable.group(
    {
      firstNames: ['', Validators.required],
      lastNames: ['', Validators.required],
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(12),
          Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/),
        ],
      ],
      passwordConfirmation: ['', Validators.required],
      acceptedTerms: [false, Validators.requiredTrue],
    },
    { validators: passwordsMatch },
  );
  protected readonly otpForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(8)]],
  });
  protected readonly acceptedTerms = this.form.controls.acceptedTerms;

  protected readonly uploadingPhoto = signal(false);
  protected readonly photoError = signal<string | null>(null);
  protected readonly photoPreview = signal<string | null>(null);
  protected readonly avatarKey = signal<string | null>(null);

  /** The invited address, shown read-only: the invitation fixes it. */
  protected readonly email = computed(() => this.invitation()?.email ?? '');

  /** Heading of the shared auth card for the step on screen. */
  protected readonly shellTitle = computed(() => {
    this.i18n.lang();
    switch (this.state()) {
      case 'otp':
        return this.i18n.t('auth.staffInvitation.otp.title');
      case 'signIn':
        return this.i18n.t('auth.staffInvitation.existing.title');
      case 'login':
        return this.i18n.t('auth.staffInvitation.login.title');
      case 'error':
        return this.i18n.t('auth.staffInvitation.errors.title');
      default:
        return this.i18n.t('auth.staffInvitation.title');
    }
  });

  /** Lead line under the heading for the step on screen. */
  protected readonly shellSubtitle = computed(() => {
    this.i18n.lang();
    switch (this.state()) {
      case 'confirm':
        return this.i18n.t('auth.staffInvitation.confirm');
      case 'register':
        return this.i18n.t('auth.staffInvitation.subtitle');
      case 'otp':
        return this.i18n.t('auth.staffInvitation.otp.description');
      case 'signIn':
        return this.i18n.t('auth.staffInvitation.existing.description');
      case 'login':
        return this.i18n.t('auth.staffInvitation.login.description');
      case 'error':
        return this.message();
      default:
        return undefined;
    }
  });

  protected fieldError(control: 'firstNames' | 'lastNames' | 'password'): string {
    const field = this.form.controls[control];
    if (!field.invalid || !field.touched) return '';
    if (control === 'firstNames') return this.i18n.t('auth.staffInvitation.errors.firstNames');
    if (control === 'lastNames') return this.i18n.t('auth.staffInvitation.errors.lastNames');
    return this.i18n.t('auth.staffInvitation.errors.password');
  }

  protected confirmError(): string {
    const field = this.form.controls.passwordConfirmation;
    if (!field.touched) return '';
    if (field.hasError('required'))
      return this.i18n.t('auth.staffInvitation.errors.confirmPassword');
    if (this.form.hasError('mismatch'))
      return this.i18n.t('auth.staffInvitation.errors.passwordMismatch');
    return '';
  }

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.title.setTitle(this.i18n.t('auth.staffInvitation.title'));
    });
    this.destroyRef.onDestroy(() => {
      const preview = this.photoPreview();
      if (preview) URL.revokeObjectURL(preview);
    });
    if (!this.token) this.showInvalid();
  }

  /** Client-side checks are UX only; users-service is the authority. */
  protected onPhotoSelected(files: File[]): void {
    const file = files[0];
    if (!file || this.uploadingPhoto()) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      this.photoError.set(this.i18n.t('auth.staffInvitation.invalidPhotoType'));
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      this.photoError.set(this.i18n.t('auth.staffInvitation.photoTooLarge'));
      return;
    }

    this.photoError.set(null);
    this.uploadingPhoto.set(true);
    this.invitationService
      .uploadAvatar(this.token, file)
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
          this.photoError.set(this.i18n.t('auth.staffInvitation.photoUploadFailed'));
        },
      });
  }

  protected removePhoto(): void {
    const preview = this.photoPreview();
    if (preview) URL.revokeObjectURL(preview);
    this.photoPreview.set(null);
    this.avatarKey.set(null);
    this.photoError.set(null);
  }

  /** Peek only after a click, so a mail scanner cannot spend the rate limit. */
  protected continueFromLink(): void {
    if (!this.token || this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    this.state.set('loading');
    this.invitationService.peek(this.token).subscribe({
      next: response => {
        this.busy.set(false);
        this.invitation.set(response);
        if (response.nextStep === 'register') this.state.set('register');
        else if (response.nextStep === 'sign_in') this.state.set('signIn');
        else this.showInvalid();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.showFailure(error, 'confirm');
      },
    });
  }

  protected submitRegistration(): void {
    this.form.controls.password.setValue(this.form.controls.password.value.trim());
    this.form.controls.passwordConfirmation.setValue(
      this.form.controls.passwordConfirmation.value.trim(),
    );
    if (this.form.invalid || this.busy() || this.uploadingPhoto()) {
      this.form.markAllAsTouched();
      return;
    }
    const termsVersion = this.termsVersion();
    if (!termsVersion) {
      this.message.set(this.i18n.t('auth.staffInvitation.errors.termsUnavailable'));
      return;
    }
    this.busy.set(true);
    this.message.set('');
    const { firstNames, lastNames, password, passwordConfirmation } = this.form.getRawValue();
    const avatarKey = this.avatarKey();
    this.invitationService
      .register({
        token: this.token,
        firstNames,
        lastNames,
        password,
        passwordConfirmation,
        termsVersion,
        ...(avatarKey ? { avatarKey } : {}),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.state.set('otp');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (error instanceof ApiError && PHOTO_REJECTIONS.includes(error.slug ?? '')) {
            // The photo is checked on this step, so the person fixes it here, not at the code.
            this.removePhoto();
            this.photoError.set(
              this.i18n.t(
                error.slug === 'invalid-avatar'
                  ? 'auth.staffInvitation.invalidPhoto'
                  : 'auth.staffInvitation.photoUploadFailed',
              ),
            );
            return;
          }
          if (error instanceof ApiError && error.slug === 'validation') {
            this.message.set(this.i18n.t('auth.staffInvitation.errors.validation'));
            return;
          }
          this.showFailure(error, 'register');
        },
      });
  }

  protected verifyOtp(): void {
    if (this.otpForm.invalid || this.busy()) {
      this.otpForm.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.message.set('');
    this.resendFailed.set(false);
    this.invitationService.verifyOtp(this.token, this.otpForm.controls.code.value).subscribe({
      next: step => {
        if (step.nextStep === 'portal' && step.expiresIn != null) {
          this.authService.adoptSession({ expiresIn: step.expiresIn }).subscribe({
            next: () => {
              this.busy.set(false);
              this.state.set('login');
            },
            error: () => {
              this.busy.set(false);
              // Verification succeeded; only adopting its session failed. The account can sign in.
              this.state.set('signIn');
            },
          });
          return;
        }
        if (step.nextStep === 'sign_in' || step.nextStep === 'login') {
          this.busy.set(false);
          this.state.set('signIn');
          return;
        }
        this.busy.set(false);
        this.showInvalid();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.showFailure(error, 'otp');
      },
    });
  }

  protected goToPortal(): void {
    void this.router.navigateByUrl('/dashboard');
  }

  protected resendOtp(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.resendFailed.set(false);
    this.invitationService.resendOtp(this.token).subscribe({
      next: () => {
        this.busy.set(false);
        this.message.set(this.i18n.t('auth.staffInvitation.otp.resendGeneric'));
      },
      error: (error: unknown) => {
        this.busy.set(false);
        // A rejected token gets the same answer as a success, so the link's state is not revealed;
        // a failure that never reached a decision says so instead of promising a code.
        const transient = isTransientFailure(error);
        this.resendFailed.set(transient);
        this.message.set(
          this.i18n.t(
            transient
              ? 'auth.staffInvitation.errors.unavailable'
              : 'auth.staffInvitation.otp.resendGeneric',
          ),
        );
      },
    });
  }

  protected roleName(): string {
    this.i18n.lang();
    const role = this.invitation()?.role;
    return this.i18n.t(`navbar.roles.${role ?? 'PROFESSOR'}`);
  }

  protected expiryText(value: string): string {
    const locale =
      this.i18n.lang() === 'es' ? 'es-AR' : this.i18n.lang() === 'pt' ? 'pt-BR' : 'en-US';
    return new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  }

  /** A transient failure keeps the person on `step` to retry; anything else ends the flow. */
  private showFailure(error: unknown, step: InvitationState): void {
    const status = httpStatusOf(error);
    if (step === 'otp' && (status === 0 || (status !== null && status >= 500))) {
      this.verificationUncertain.set(true);
    }
    if (!isTransientFailure(error)) {
      this.showInvalid();
      return;
    }
    this.state.set(step);
    this.message.set(
      this.i18n.t(
        this.verificationUncertain()
          ? 'auth.staffInvitation.errors.verificationUncertain'
          : 'auth.staffInvitation.errors.unavailable',
      ),
    );
  }

  private showInvalid(): void {
    this.state.set('error');
    this.message.set(
      this.i18n.t(
        this.verificationUncertain()
          ? 'auth.staffInvitation.errors.verificationUncertain'
          : 'auth.staffInvitation.errors.invalid',
      ),
    );
  }
}
