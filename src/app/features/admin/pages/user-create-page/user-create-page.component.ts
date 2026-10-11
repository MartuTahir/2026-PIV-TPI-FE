import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { SidePanelComponent } from '../../../../core/ui/side-panel/side-panel.component';
import { GenericButton, GenericCard, GenericInput, GenericTitle } from '@2026-p4-fe/ui';

/** RF-ROL-03 - this form only creates ADMIN accounts. PROFESSOR and STUDENT
 *  come in through whitelist + self-registration, never from here. */
@Component({
  selector: 'app-user-create-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    SidePanelComponent,
    RouterLink,
    GenericButton,
    GenericCard,
    GenericInput,
    GenericTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './user-create-page.component.html',
  styleUrl: './user-create-page.component.css',
})
export class UserCreatePageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminUsersService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  /** Renders as a side panel next to the users table and emits `created` instead of navigating. */
  readonly embedded = input(false);
  readonly created = output();
  readonly cancelled = output();

  protected readonly form = this.fb.nonNullable.group({
    firstNames: ['', Validators.required],
    lastNames: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    const { firstNames, lastNames, email, password } = this.form.getRawValue();

    this.adminService.createUser({ firstNames, lastNames, email, password }).subscribe({
      next: () => {
        this.loading.set(false);
        this.toast.success('Administrador creado', `${firstNames} ${lastNames} fue dado de alta.`);
        if (this.embedded()) {
          this.created.emit();
        } else {
          void this.router.navigateByUrl('/admin/users');
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError && error.slug === 'duplicate-email') {
          this.errorMessage.set('Ya existe una cuenta con ese email.');
        } else if (error instanceof ApiError && error.slug === 'validation') {
          this.errorMessage.set('Revisá los datos ingresados.');
        } else if (error instanceof ApiError) {
          this.errorMessage.set(error.message);
        } else {
          this.errorMessage.set('No pudimos crear el usuario. Probá de nuevo.');
        }
      },
    });
  }
}
