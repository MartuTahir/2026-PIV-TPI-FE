import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import {
  GenericButton,
  GenericButtonStyle,
  GenericCheckbox,
  GenericInput,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';
import { AuthShell } from '../../ui/auth-shell/auth-shell';
import { PasswordStrength } from '../../ui/password-strength/password-strength';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';

type Tab = 'student' | 'professor' | 'gestor';

/** Mirrors PasswordPolicy.MIN_CHARACTERS in users-service — keep both in sync. */
const PASSWORD_VALIDATORS = [
  Validators.required,
  Validators.minLength(12),
  Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/),
];

@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthShell,
    GenericButton,
    GenericButtonStyle,
    GenericInput,
    GenericTabs,
    GenericCheckbox,
    PasswordStrength,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './register-page.component.html',
  styleUrl: './register-page.component.css',
})
export class RegisterPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly roleTabItems: (GenericTabItem & { id: Tab })[] = [
    { id: 'student', label: 'Estudiante' },
    { id: 'professor', label: 'Profesor' },
    { id: 'gestor', label: 'Gestor' },
  ];
  protected readonly tab = signal<Tab>('student');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showTerms = signal(false);

  protected readonly terms = toSignal(this.authService.terms().pipe(catchError(() => of(null))), {
    initialValue: null,
  });

  protected readonly studentForm = this.fb.nonNullable.group({
    firstNames: ['', Validators.required],
    lastNames: ['', Validators.required],
    legajo: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    invitationCode: ['', Validators.required],
    password: ['', PASSWORD_VALIDATORS],
    acceptTerms: [false, Validators.requiredTrue],
  });

  protected readonly professorForm = this.fb.nonNullable.group({
    firstNames: ['', Validators.required],
    lastNames: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', PASSWORD_VALIDATORS],
    acceptTerms: [false, Validators.requiredTrue],
  });

  protected readonly gestorForm = this.fb.nonNullable.group({
    firstNames: ['', Validators.required],
    lastNames: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', PASSWORD_VALIDATORS],
    acceptTerms: [false, Validators.requiredTrue],
  });

  onTabChange(item: GenericTabItem): void {
    const tab = this.roleTabItems.find(candidate => candidate.id === item.id);
    if (tab) this.setTab(tab.id);
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    this.errorMessage.set(null);
  }

  submit(): void {
    const termsVersion = this.terms()?.version;
    if (!termsVersion) {
      this.errorMessage.set(
        'No pudimos cargar los términos y condiciones vigentes. Recargá la página.',
      );
      return;
    }

    const form =
      this.tab() === 'student'
        ? this.studentForm
        : this.tab() === 'professor'
          ? this.professorForm
          : this.gestorForm;
    form.controls.password.setValue(form.controls.password.value.trim());
    if (form.invalid || this.loading()) {
      form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.loading.set(true);

    const request$ =
      this.tab() === 'student'
        ? (() => {
            const { acceptTerms: _accept, ...body } = this.studentForm.getRawValue();
            return this.authService.registerStudent({ ...body, termsVersion });
          })()
        : this.tab() === 'professor'
          ? (() => {
              const { acceptTerms: _accept, ...body } = this.professorForm.getRawValue();
              return this.authService.registerProfessor({ ...body, termsVersion });
            })()
          : (() => {
              const { acceptTerms: _accept, ...body } = this.gestorForm.getRawValue();
              return this.authService.registerGestor({ ...body, termsVersion });
            })();

    request$.subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigate(['/register/confirmation'], {
          state: { email: form.controls.email.value },
        });
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError) {
          if (error.slug === 'duplicate-email') {
            this.errorMessage.set('Ya existe una cuenta registrada con ese email.');
          } else if (error.slug === 'email-not-whitelisted') {
            this.errorMessage.set(
              this.tab() === 'student'
                ? 'Solo podés registrarte con tu email institucional.'
                : 'Tu email no está en la lista de habilitados. Contactá a un administrador.',
            );
          } else if (error.slug === 'validation') {
            this.errorMessage.set(
              'Revisá los datos ingresados: alguno no cumple el formato esperado.',
            );
          } else {
            this.errorMessage.set(error.message);
          }
        } else {
          this.errorMessage.set('No pudimos completar el registro. Probá de nuevo.');
        }
      },
    });
  }
}
