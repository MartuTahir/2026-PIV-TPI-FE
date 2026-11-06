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
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericImportButton,
  GenericInput,
  GenericOtpInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { RegionalFormatService } from '../../../../core/format';
import {
  authScopedPath,
  defaultAuthenticatedPath,
  isPlatformNamespace,
} from '../../../../core/auth/auth-navigation.util';
import { OrganizationContextService } from '../../../../core/organization/organization-context.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { ImageCropDialogComponent } from '../../../../core/ui/image-crop-dialog/image-crop-dialog.component';
import { httpStatusOf } from '../../../../core/interceptors/auth.interceptor';
import { VERIFICATION_CODE_LENGTH } from '../../../../core/utils/verification-code';
import { AuthCardHead } from '../../ui/auth-card-head/auth-card-head';
import { AuthStageController } from '../../ui/auth-stage/auth-stage.controller';
import { AuthSteps, InvitationStep } from '../../ui/auth-steps/auth-steps';
import { PasswordStrength } from '../../ui/password-strength/password-strength';
import { ApiError } from '../../../../core/models/problem-details.model';
import { NAMES_MAX_LENGTH, passwordFitsLimit } from '../../data-access/account-field-limits';
import { invitationErrorMessage } from '../../data-access/invitation-errors';
import { isSameEmail } from '../../data-access/invitation-session';
import { consumeInvitationToken } from '../../data-access/invitation-token';
import {
  StaffInvitationPeek,
  StaffInvitationService,
} from '../../data-access/staff-invitation.service';
import { TermsAcceptanceComponent } from '../../ui/terms-acceptance/terms-acceptance.component';

type InvitationState =
  'confirm' | 'loading' | 'otherSession' | 'register' | 'otp' | 'login' | 'signIn' | 'error';

/** The registration form is two screens: the details first, then the optional photo. */
type RegisterPhase = 'data' | 'photo';

/** How long the mascot stays startled after a mistake. */
const OOPS_MS = 600;
/** How long the mascot celebrates an activated account. */
const HAPPY_MS = 1600;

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

/** The server refused the typed code, not the invitation: the code step stays open to retry. */
function isRejectedCode(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.slug === 'invalid-code' || error.slug === 'validation')
  );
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
    AuthCardHead,
    AuthSteps,
    ErrorStateComponent,
    ImageCropDialogComponent,
    ReactiveFormsModule,
    RouterLink,
    GenericAvatar,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericImportButton,
    GenericInput,
    GenericOtpInput,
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
  /** `/platform/staff-invitation`: the invitation carries a platform pack, not an organization role. */
  private readonly onPlatform = isPlatformNamespace(this.router);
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
  private readonly format = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);
  private readonly title = inject(Title);
  private readonly destroyRef = inject(DestroyRef);
  /** Present when the page renders inside the auth stage; without it every change is immediate. */
  private readonly stage = inject(AuthStageController, { optional: true });
  /** `versionCode` the shared terms widget resolved; null while it is unknown/unavailable. */
  protected readonly termsVersion = signal<string | null>(null);

  protected readonly token = consumeInvitationToken(this.route.snapshot.fragment, () =>
    this.location.replaceState(this.location.path()),
  );
  protected readonly state = signal<InvitationState>(this.token ? 'confirm' : 'error');
  protected readonly message = signal('');
  protected readonly invitation = signal<StaffInvitationPeek | null>(null);
  protected readonly busy = signal(false);
  protected readonly registerPhase = signal<RegisterPhase>('data');
  /** The account exists and its code was sent: going back only reviews, it never registers again. */
  protected readonly registered = signal(false);
  /** Photo key the staged registration was sent with: changing it needs another registration. */
  private readonly registeredAvatarKey = signal<string | null>(null);
  protected readonly codeLength = VERIFICATION_CODE_LENGTH;
  protected readonly namesMaxLength = NAMES_MAX_LENGTH;
  /** A lost verification response may arrive after the account was already activated. */
  protected readonly verificationUncertain = signal(false);
  /** The new code could not be asked for (no connection, server failure): not the generic answer. */
  protected readonly resendFailed = signal(false);
  protected readonly form = this.fb.nonNullable.group(
    {
      firstNames: ['', [Validators.required, Validators.maxLength(NAMES_MAX_LENGTH)]],
      lastNames: ['', [Validators.required, Validators.maxLength(NAMES_MAX_LENGTH)]],
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(12),
          Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/),
          passwordFitsLimit,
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
  /** The picked image waiting to be adjusted in the crop dialog. */
  protected readonly photoDraft = signal<File | null>(null);
  /** Upload failure shown inside the crop dialog, which stays open to retry. */
  protected readonly photoUploadError = signal<string | null>(null);
  protected readonly photoPreview = signal<string | null>(null);
  protected readonly avatarKey = signal<string | null>(null);

  /** The invited address, shown read-only: the invitation fixes it. */
  protected readonly email = computed(() => this.invitation()?.email ?? '');

  protected readonly loggingOut = signal(false);
  protected readonly logoutConfirmOpen = signal(false);

  /** Email of the session this browser holds. Null with no session, or while a gate hides `/me`. */
  protected readonly sessionEmail = computed(() => this.authService.currentUser()?.email ?? null);

  /**
   * The browser holds the session of another account. The invitation opens none, so that session
   * would still be there at the end and the sign-in link would land on it instead of the login.
   * A session whose email is unknown counts: nothing proves it belongs to the invited person.
   */
  protected readonly hasOtherSession = computed(() => {
    if (!this.authService.isAuthenticated()) return false;
    const session = this.sessionEmail();
    const invited = this.invitation()?.email;
    return session === null || invited === undefined || !isSameEmail(session, invited);
  });

  /** Step of the progress strip for the screen on screen; none for the error screen. */
  protected readonly stepperStep = computed<InvitationStep | null>(() => {
    switch (this.state()) {
      case 'confirm':
      case 'loading':
      case 'otherSession':
        return 'invitation';
      case 'register':
        return this.registerPhase() === 'data' ? 'data' : 'photo';
      case 'otp':
        return 'verification';
      case 'login':
        return 'done';
      case 'signIn':
        // An invitation for an account that already exists never went through the earlier steps.
        return this.registered() ? 'done' : null;
      default:
        return null;
    }
  });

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
      case 'register':
        return this.i18n.t(
          this.registerPhase() === 'photo'
            ? 'auth.invitationFlow.photoTitle'
            : 'auth.staffInvitation.title',
        );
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
      case 'signIn':
        return this.i18n.t('auth.staffInvitation.existing.description');
      case 'login':
        return this.i18n.t('auth.staffInvitation.login.description');
      default:
        return undefined;
    }
  });

  /** Tells the limit once a name field is full, since the input stops accepting letters. */
  protected nameLimitHint(value: string): string {
    return value.length >= NAMES_MAX_LENGTH
      ? this.i18n.t('auth.staffInvitation.namesLimitReached', { max: NAMES_MAX_LENGTH })
      : '';
  }

  protected fieldError(control: 'firstNames' | 'lastNames' | 'password'): string {
    const field = this.form.controls[control];
    if (!field.invalid || !field.touched) return '';
    if (control !== 'password' && field.hasError('maxlength'))
      return this.i18n.t('auth.staffInvitation.errors.namesTooLong', { max: NAMES_MAX_LENGTH });
    if (control === 'firstNames') return this.i18n.t('auth.staffInvitation.errors.firstNames');
    if (control === 'lastNames') return this.i18n.t('auth.staffInvitation.errors.lastNames');
    if (field.hasError('passwordTooLong'))
      return this.i18n.t('auth.invitationFlow.passwordTooLong');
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

  /** Runs a visible change of screen: the stage spins the card and swaps while it is edge-on. */
  private go(change: () => void): void {
    if (this.stage) this.stage.turn(change);
    else change();
  }

  private startled(): void {
    this.stage?.react('oops', OOPS_MS);
  }

  /** Details done: the photo is the second screen. Nothing is sent yet. */
  protected continueToPhoto(): void {
    const { firstNames, lastNames, password, passwordConfirmation, acceptedTerms } =
      this.form.controls;
    password.setValue(password.value.trim());
    passwordConfirmation.setValue(passwordConfirmation.value.trim());
    const incomplete = [firstNames, lastNames, password, passwordConfirmation, acceptedTerms].some(
      control => control.invalid,
    );
    if (incomplete || this.form.hasError('mismatch')) {
      this.form.markAllAsTouched();
      this.startled();
      return;
    }
    this.message.set('');
    this.go(() => this.registerPhase.set('photo'));
  }

  protected backToData(): void {
    this.go(() => this.registerPhase.set('data'));
  }

  /**
   * From the code screen: the photo can still change. Nothing is sent now; it is sent again
   * only if the photo differs from the one the registration went with.
   */
  protected backToPhoto(): void {
    if (this.busy()) return;
    this.message.set('');
    this.go(() => {
      this.registerPhase.set('photo');
      this.state.set('register');
    });
  }

  /** The photo screen has a different photo than the registration went with. */
  protected readonly photoChangedSinceRegistration = computed(
    () => this.registered() && this.avatarKey() !== this.registeredAvatarKey(),
  );

  /** Registers without a photo. */
  protected skipPhoto(): void {
    this.removePhoto();
    this.submitRegistration();
  }

  /** Client-side checks are UX only; users-service is the authority. */
  protected onPhotoSelected(files: File[]): void {
    const file = files[0];
    if (!file || this.uploadingPhoto()) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      this.photoError.set(this.i18n.t('auth.staffInvitation.invalidPhotoType'));
      this.startled();
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      this.photoError.set(this.i18n.t('auth.staffInvitation.photoTooLarge'));
      this.startled();
      return;
    }

    this.photoError.set(null);
    this.photoUploadError.set(null);
    this.photoDraft.set(file);
  }

  /** Uploads the photo the person adjusted in the crop dialog. */
  protected applyPhoto(file: File): void {
    if (this.uploadingPhoto()) return;
    this.photoUploadError.set(null);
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
          this.photoDraft.set(null);
          this.stage?.react('happy', OOPS_MS * 2);
        },
        error: () => {
          this.uploadingPhoto.set(false);
          this.photoUploadError.set(this.i18n.t('auth.staffInvitation.photoUploadFailed'));
        },
      });
  }

  protected cancelPhotoAdjust(): void {
    if (this.uploadingPhoto()) return;
    this.photoDraft.set(null);
    this.photoUploadError.set(null);
  }

  protected removePhoto(): void {
    const preview = this.photoPreview();
    if (preview) URL.revokeObjectURL(preview);
    this.photoPreview.set(null);
    this.avatarKey.set(null);
    this.photoError.set(null);
    this.photoDraft.set(null);
    this.photoUploadError.set(null);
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
        if (this.hasOtherSession()) this.go(() => this.state.set('otherSession'));
        else this.continueToNextStep();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.showFailure(error, 'confirm');
      },
    });
  }

  /** Moves to the screen the account needs. */
  protected continueToNextStep(): void {
    const nextStep = this.invitation()?.nextStep;
    if (nextStep === 'register') this.go(() => this.state.set('register'));
    else if (nextStep === 'sign_in') this.go(() => this.state.set('signIn'));
    else this.showInvalid();
  }

  /** Closes the other account's session. The token stays in memory, so the invitation goes on. */
  protected logoutAndContinue(): void {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.authService.logout().subscribe({
      next: () => {
        this.loggingOut.set(false);
        this.continueToNextStep();
      },
      error: () => this.loggingOut.set(false),
    });
  }

  protected submitRegistration(): void {
    if (this.registered() && !this.photoChangedSinceRegistration()) {
      // Same data and photo as the code that was sent: it stays valid.
      this.go(() => this.state.set('otp'));
      return;
    }
    this.form.controls.password.setValue(this.form.controls.password.value.trim());
    this.form.controls.passwordConfirmation.setValue(
      this.form.controls.passwordConfirmation.value.trim(),
    );
    if (this.form.invalid || this.busy() || this.uploadingPhoto()) {
      this.form.markAllAsTouched();
      // The mistakes are shown on the details screen.
      this.registerPhase.set('data');
      this.startled();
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
          this.registered.set(true);
          this.registeredAvatarKey.set(avatarKey);
          this.form.disable();
          this.go(() => this.state.set('otp'));
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (error instanceof ApiError && PHOTO_REJECTIONS.includes(error.slug ?? '')) {
            // The photo is checked on this step, so the person fixes it here, not at the code.
            this.removePhoto();
            this.startled();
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
            this.startled();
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
              this.go(() => this.state.set('login'));
              this.stage?.react('happy', HAPPY_MS);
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
        this.startled();
        if (isRejectedCode(error)) {
          // A mistyped code is not a dead invitation: the person fixes it on this same step.
          this.message.set(
            invitationErrorMessage(
              error,
              this.i18n.t('auth.staffInvitation.errors.validation'),
              this.i18n,
            ),
          );
          return;
        }
        this.showFailure(error, 'otp');
      },
    });
  }

  protected goToPortal(): void {
    void this.router.navigateByUrl(defaultAuthenticatedPath(this.router));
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
    // Naming an organization role would mislead: the operator chose the access through a pack.
    if (this.onPlatform) return this.i18n.t('auth.staffInvitation.platformRole');
    const role = this.invitation()?.role;
    return this.i18n.t(`navbar.roles.${role ?? 'PROFESSOR'}`);
  }

  protected expiryText(value: string): string {
    return this.format.dateTime(value);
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
