import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import { GenericButton, GenericCheckbox, GenericInput } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { TermsOfService } from '../../../../core/models/auth.model';
import { AuthShell } from '../../ui/auth-shell/auth-shell';
import {
  StaffInvitationPeek,
  StaffInvitationService,
} from '../../data-access/staff-invitation.service';

type InvitationState = 'loading' | 'register' | 'otp' | 'login' | 'error';

@Component({
  selector: 'app-staff-invitation-page',
  standalone: true,
  imports: [
    AuthShell,
    ReactiveFormsModule,
    RouterLink,
    GenericButton,
    GenericCheckbox,
    GenericInput,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './staff-invitation.component.html',
})
export class StaffInvitationComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly fb = inject(FormBuilder);
  private readonly invitationService = inject(StaffInvitationService);
  private readonly authService = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly title = inject(Title);
  protected readonly terms = signal<TermsOfService | null>(null);

  protected readonly token = this.readToken(this.route.snapshot.fragment);
  protected readonly state = signal<InvitationState>(this.token ? 'loading' : 'error');
  protected readonly message = signal('');
  protected readonly invitation = signal<StaffInvitationPeek | null>(null);
  protected readonly busy = signal(false);
  protected readonly form = this.fb.nonNullable.group({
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
    acceptedTerms: [false, Validators.requiredTrue],
  });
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

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.title.setTitle(this.i18n.t('auth.staffInvitation.title'));
    });
    if (!this.token) {
      this.showInvalid();
      return;
    }
    this.location.replaceState('/staff-invitation');
    this.authService
      .terms()
      .pipe(catchError(() => of(null)))
      .subscribe(terms => this.terms.set(terms));
    this.invitationService.peek(this.token).subscribe({
      next: response => {
        this.invitation.set(response);
        this.state.set('register');
      },
      error: () => this.showInvalid(),
    });
  }

  protected submitRegistration(): void {
    if (this.form.invalid || this.busy()) {
      this.form.markAllAsTouched();
      return;
    }
    const termsVersion = this.terms()?.version;
    if (!termsVersion) {
      this.message.set(this.i18n.t('auth.staffInvitation.errors.termsUnavailable'));
      return;
    }
    this.busy.set(true);
    const { firstNames, lastNames, password } = this.form.getRawValue();
    this.invitationService
      .register({ token: this.token, firstNames, lastNames, password, termsVersion })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.state.set('otp');
        },
        error: () => {
          this.busy.set(false);
          this.showInvalid();
        },
      });
  }

  protected verifyOtp(): void {
    if (this.otpForm.invalid || this.busy()) {
      this.otpForm.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.invitationService.verifyOtp(this.token, this.otpForm.controls.code.value).subscribe({
      next: () => {
        this.busy.set(false);
        this.state.set('login');
      },
      error: () => {
        this.busy.set(false);
        this.showInvalid();
      },
    });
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

  private readToken(fragment: string | null): string {
    if (!fragment?.startsWith('token=')) return '';
    try {
      return decodeURIComponent(fragment.slice(6));
    } catch {
      return '';
    }
  }
}
