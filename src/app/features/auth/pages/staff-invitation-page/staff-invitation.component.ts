import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericInput,
  GenericPageLoading,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  authScopedPath,
  defaultAuthenticatedPath,
} from '../../../../core/auth/auth-navigation.util';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { OrganizationContextService } from '../../../../core/organization/organization-context.service';
import {
  invitationErrorMessage,
  isFatalInvitationError,
} from '../../data-access/invitation-errors';
import { consumeInvitationToken } from '../../data-access/invitation-token';
import {
  StaffInvitationPeek,
  StaffInvitationService,
} from '../../data-access/staff-invitation.service';
import { AuthCardHead } from '../../ui/auth-card-head/auth-card-head';
import { TermsAcceptanceComponent } from '../../ui/terms-acceptance/terms-acceptance.component';

type InvitationState = 'confirm' | 'loading' | 'register' | 'otp' | 'login' | 'signIn' | 'error';

function passwordsMatch(group: {
  value: { password: string; passwordConfirmation: string };
}): ValidationErrors | null {
  return group.value.password.trim() === group.value.passwordConfirmation.trim()
    ? null
    : { mismatch: true };
}

@Component({
  selector: 'app-staff-invitation-page',
  standalone: true,
  imports: [
    AuthCardHead,
    ReactiveFormsModule,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericInput,
    GenericPageLoading,
    TPipe,
    TermsAcceptanceComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './staff-invitation.component.html',
  styleUrl: './staff-invitation.component.css',
})
export class StaffInvitationComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly fb = inject(FormBuilder);
  private readonly invitationService = inject(StaffInvitationService);
  private readonly authService = inject(AuthService);
  private readonly organizationContext = inject(OrganizationContextService);
  private readonly i18n = inject(I18nPort);
  private readonly title = inject(Title);
  protected readonly loginUrl = computed(() => {
    const organizationSlug = this.organizationContext.slug();
    return organizationSlug
      ? `/o/${encodeURIComponent(organizationSlug)}/login`
      : authScopedPath(this.router, 'login');
  });
  /** `versionCode` the shared terms widget resolved; null while it is unknown/unavailable. */
  protected readonly termsVersion = signal<string | null>(null);

  protected readonly token = consumeInvitationToken(this.route.snapshot.fragment, () =>
    this.location.replaceState(this.location.path()),
  );
  protected readonly state = signal<InvitationState>(this.token ? 'confirm' : 'error');
  protected readonly message = signal('');
  protected readonly invitation = signal<StaffInvitationPeek | null>(null);
  protected readonly busy = signal(false);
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
    if (!this.token) this.showInvalid();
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
        else {
          this.state.set('error');
          this.showRequestError();
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (error instanceof ApiError && error.slug === 'invalid-invitation') {
          this.showInvalid();
          return;
        }
        this.state.set('error');
        this.showRequestError(error);
      },
    });
  }

  protected submitRegistration(): void {
    this.form.controls.password.setValue(this.form.controls.password.value.trim());
    this.form.controls.passwordConfirmation.setValue(
      this.form.controls.passwordConfirmation.value.trim(),
    );
    if (this.form.invalid || this.busy()) {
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
    this.invitationService
      .register({
        token: this.token,
        firstNames,
        lastNames,
        password,
        passwordConfirmation,
        termsVersion,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.state.set('otp');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (error instanceof ApiError && error.slug === 'validation') {
            this.message.set(this.i18n.t('auth.staffInvitation.errors.validation'));
            return;
          }
          if (error instanceof ApiError && error.slug === 'invalid-invitation') {
            this.showInvalid();
            return;
          }
          if (isFatalInvitationError(error)) this.state.set('error');
          this.showRequestError(error);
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
              this.message.set(this.i18n.t('auth.staffInvitation.accountCreated'));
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
        this.showRequestError();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (error instanceof ApiError && error.slug === 'invalid-invitation') {
          this.showInvalid();
          return;
        }
        if (isFatalInvitationError(error)) this.state.set('error');
        this.showRequestError(error);
      },
    });
  }

  protected goToPortal(): void {
    void this.router.navigateByUrl(defaultAuthenticatedPath(this.router));
  }

  protected resendOtp(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.invitationService.resendOtp(this.token).subscribe({
      next: () => {
        this.busy.set(false);
        this.message.set(this.i18n.t('auth.staffInvitation.otp.resendGeneric'));
      },
      error: () => {
        this.busy.set(false);
        this.message.set(this.i18n.t('auth.staffInvitation.otp.resendGeneric'));
      },
    });
  }

  protected roleName(): string {
    this.i18n.lang();
    const role = this.invitation()?.role;
    return this.i18n.t(`navbar.roles.${role ?? 'PROFESSOR'}`);
  }

  protected expiryText(value: string): string {
    const locale = this.i18n.lang() === 'es' ? 'es-AR' : 'en-US';
    return new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  }

  private showInvalid(): void {
    this.state.set('error');
    this.message.set(this.i18n.t('auth.staffInvitation.errors.invalid'));
  }

  private showRequestError(error?: unknown): void {
    this.message.set(
      invitationErrorMessage(
        error,
        this.i18n.t('auth.staffInvitation.errors.unavailable'),
        this.i18n,
      ),
    );
  }
}
