import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import { GenericButton, GenericCheckbox, GenericInput } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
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
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    GenericButton,
    GenericCheckbox,
    GenericInput,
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
  private readonly terms = toSignal(this.authService.terms().pipe(catchError(() => of(null))), {
    initialValue: null,
  });

  protected readonly token = this.route.snapshot.fragment?.startsWith('token=')
    ? decodeURIComponent(this.route.snapshot.fragment.slice(6))
    : '';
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
    if (control === 'firstNames') return 'Ingresá tus nombres.';
    if (control === 'lastNames') return 'Ingresá tus apellidos.';
    return 'Usá al menos 12 caracteres con mayúscula, minúscula y número.';
  }

  constructor() {
    if (!this.token) return;
    this.location.replaceState('/staff-invitation');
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
      this.message.set('No pudimos cargar los términos vigentes. Recargá la página.');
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
        this.message.set('Si la invitación sigue vigente, recibirás un nuevo código.');
      },
      error: () => {
        this.busy.set(false);
        this.message.set('Si la invitación sigue vigente, recibirás un nuevo código.');
      },
    });
  }

  protected roleName(): string {
    const role = this.invitation()?.role;
    return role === 'ADMIN' ? 'administrador' : role === 'GESTOR' ? 'gestor' : 'profesor';
  }

  private showInvalid(): void {
    this.state.set('error');
    this.message.set('El enlace de invitación no es válido o venció.');
  }
}
