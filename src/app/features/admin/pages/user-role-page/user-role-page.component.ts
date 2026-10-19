import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { TPipe } from '../../../../core/i18n';
import { SidePanelComponent } from '../../../../core/ui/side-panel/side-panel.component';
import { RoleLabelPipe } from '../../../../core/utils/role-label.pipe';
import { Role } from '../../../../core/models/auth.model';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import {
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericRadioGroup,
  GenericRadioOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

@Component({
  selector: 'app-user-role-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    SidePanelComponent,
    GenericCard,
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericRadioGroup,
    GenericTitle,
    TPipe,
  ],
  // RoleLabelPipe names the roles exactly as the rest of the app does.
  providers: [RoleLabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './user-role-page.component.html',
  styleUrl: './user-role-page.component.css',
})
export class UserRolePageComponent {
  private readonly adminService = inject(AdminUsersService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly roleLabel = inject(RoleLabelPipe);

  readonly id = input.required<string>();
  /** Renders as a side panel next to a table and emits `saved` instead of navigating. */
  readonly embedded = input(false);
  /** Preselected; saving it again is blocked because nothing would change. */
  readonly currentRole = input<Role>();
  /** Shown under the panel title so the admin sees whose role is changing. */
  readonly userName = input<string>();
  readonly saved = output<Role>();
  readonly cancelled = output();

  protected readonly allRoles = computed(() => this.permissions.assignableRoles());
  protected readonly roleOptions = computed<GenericRadioOption[]>(() =>
    this.allRoles().map(role => ({ value: role, label: this.roleLabel.transform(role) })),
  );
  protected readonly selectedRole = linkedSignal<Role | null>(() => this.currentRole() ?? null);
  protected readonly unchanged = computed(
    () => this.selectedRole() === null || this.selectedRole() === this.currentRole(),
  );
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  selectRole(role: Role): void {
    this.selectedRole.set(role);
  }

  /** Keeps only a role this session can assign; the radios never offer any other. */
  protected onRoleChange(value: string | undefined): void {
    const role = this.allRoles().find(candidate => candidate === value);
    if (role !== undefined) this.selectRole(role);
  }

  submit(): void {
    const role = this.selectedRole();
    if (role === null || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    this.adminService.changeRole(this.id(), { role }).subscribe({
      next: () => {
        this.loading.set(false);
        this.toast.success('Rol actualizado');
        if (this.embedded()) {
          this.saved.emit(role);
        } else {
          void this.router.navigateByUrl('/admin/users');
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError && error.slug === 'last-admin') {
          this.errorMessage.set('No se puede quitar el rol ADMIN al último administrador.');
        } else if (error instanceof ApiError && error.slug === 'invalid-transition') {
          this.errorMessage.set('Ese cambio de rol no está permitido.');
        } else if (error instanceof ApiError) {
          this.errorMessage.set(error.message);
        } else {
          this.errorMessage.set('No pudimos cambiar el rol. Probá de nuevo.');
        }
      },
    });
  }
}
