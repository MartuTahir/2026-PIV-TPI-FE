import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { WhitelistableRole } from '../../data-access/admin-users.model';
import { SidePanelComponent } from '../../../../core/ui/side-panel/side-panel.component';
import {
  GenericButton,
  GenericCard,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

const ROLE_ORDER: WhitelistableRole[] = ['ADMIN', 'GESTOR', 'PROFESSOR'];

/** Creates an ADMIN account directly (RF-ROL-03) or invites a GESTOR / PROFESSOR through the whitelist.
 *  ADMIN sees every role; GESTOR only GESTOR and PROFESSOR. STUDENT self-registers. */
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
    GenericSelect,
    GenericTitle,
    TPipe,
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
  private readonly permissions = inject(PermissionsService);
  protected readonly i18n = inject(I18nPort);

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

  protected readonly roleOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ROLE_ORDER.filter(role => role !== 'ADMIN' || this.permissions.can('createUsers')).map(
      role => ({ value: role, label: this.i18n.t(`admin.userCreate.roles.${role}`) }),
    );
  });
  protected readonly role = signal<WhitelistableRole>(
    this.permissions.can('createUsers') ? 'ADMIN' : 'GESTOR',
  );
  protected readonly isAdminRole = computed(() => this.role() === 'ADMIN');
  protected readonly submitLabel = computed(() => {
    this.i18n.lang();
    const suffix = this.isAdminRole() ? 'createAdmin' : 'sendInvitation';
    const busy = this.isAdminRole() ? 'creating' : 'sending';
    return this.i18n.t(`admin.userCreate.${this.loading() ? busy : suffix}`);
  });

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    this.syncRoleControls();
  }

  protected setRole(value: string): void {
    if (!this.roleOptions().some(option => option.value === value)) return;
    this.role.set(value as WhitelistableRole);
    this.errorMessage.set(null);
    this.syncRoleControls();
  }

  /** Only an ADMIN account is created with a name and password; an invitation needs just the email. */
  private syncRoleControls(): void {
    for (const control of [
      this.form.controls.firstNames,
      this.form.controls.lastNames,
      this.form.controls.password,
    ]) {
      if (this.isAdminRole()) control.enable();
      else control.disable();
    }
  }

  /** Clears the form after a success, so a panel kept alive by its parent reopens empty. */
  private resetForm(): void {
    this.form.reset();
    this.errorMessage.set(null);
  }

  submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    if (!this.isAdminRole()) {
      this.invite();
      return;
    }
    const { firstNames, lastNames, email, password } = this.form.getRawValue();

    this.adminService.createUser({ firstNames, lastNames, email, password }).subscribe({
      next: () => {
        this.loading.set(false);
        this.toast.success(
          this.i18n.t('admin.userCreate.adminCreatedTitle'),
          this.i18n.t('admin.userCreate.adminCreatedBody', { name: `${firstNames} ${lastNames}` }),
        );
        if (this.embedded()) {
          this.resetForm();
          this.created.emit();
        } else {
          void this.router.navigateByUrl('/admin/users');
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const key = 'admin.userCreate.errors.';
        if (error instanceof ApiError && error.slug === 'duplicate-email') {
          this.errorMessage.set(this.i18n.t(`${key}duplicateEmail`));
        } else if (error instanceof ApiError && error.slug === 'validation') {
          this.errorMessage.set(this.i18n.t(`${key}validation`));
        } else if (error instanceof ApiError) {
          this.errorMessage.set(error.message);
        } else {
          this.errorMessage.set(this.i18n.t(`${key}generic`));
        }
      },
    });
  }

  /** GESTOR / PROFESSOR: authorizes the email, and the backend issues the invitation link. */
  private invite(): void {
    const { email } = this.form.getRawValue();
    this.adminService.addEmailToWhitelist({ email, role: this.role() }).subscribe({
      next: () => {
        this.loading.set(false);
        this.toast.success(
          this.i18n.t('admin.userCreate.invitationSentTitle'),
          this.i18n.t('admin.whitelist.invitationCreated'),
        );
        if (this.embedded()) {
          this.resetForm();
          this.created.emit();
        } else {
          void this.router.navigateByUrl('/admin/users');
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(this.inviteErrorMessage(error));
      },
    });
  }

  private inviteErrorMessage(error: unknown): string {
    const key = 'admin.whitelist.errors.';
    if (!(error instanceof ApiError)) return this.i18n.t(`${key}invitationCreate`);
    switch (error.slug) {
      case 'duplicate-email':
        return this.i18n.t(`${key}duplicate`);
      case 'already-registered':
        return this.i18n.t(`${key}alreadyRegistered`);
      case 'already-registered-other-role': {
        const current = error.problem.currentRole;
        return this.i18n.t(`${key}alreadyRegisteredOtherRole`, {
          role: current ? this.i18n.t(`navbar.roles.${current}`) : '',
        });
      }
      case 'email-not-whitelisted':
        return this.i18n.t(`${key}institutional`);
      case 'validation':
        return this.i18n.t(`${key}validation`);
      case 'access-denied':
        return this.i18n.t(`${key}roleDenied`);
      default:
        return this.i18n.t(`${key}invitationCreate`);
    }
  }
}
