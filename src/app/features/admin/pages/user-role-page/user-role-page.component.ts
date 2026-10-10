import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { RoleLabelPipe } from '../../../../core/utils/role-label.pipe';
import { Role } from '../../../../core/models/auth.model';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { GenericButton, GenericCard, GenericTitle } from '@2026-p4-fe/ui';

@Component({
  selector: 'app-user-role-page',
  standalone: true,
  imports: [RouterLink, RoleLabelPipe, GenericCard, GenericButton, GenericTitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './user-role-page.component.html',
  styleUrl: './user-role-page.component.css',
})
export class UserRolePageComponent {
  private readonly adminService = inject(AdminUsersService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();
  protected readonly allRoles = computed(() => this.permissions.assignableRoles());
  protected readonly selectedRole = signal<Role | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  selectRole(role: Role): void {
    this.selectedRole.set(role);
  }

  onRoleKeydown(event: KeyboardEvent, currentRole: Role): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

    const roles = this.allRoles();
    const currentIndex = roles.indexOf(currentRole);
    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = (currentIndex + 1) % roles.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex = (currentIndex - 1 + roles.length) % roles.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = roles.length - 1;
        break;
      default:
        return;
    }

    const nextRole = roles[nextIndex];
    if (nextRole === undefined) return;

    event.preventDefault();
    this.selectRole(nextRole);
    const radioGroup = (event.currentTarget as HTMLElement).parentElement;
    radioGroup?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[nextIndex]?.focus();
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
        void this.router.navigateByUrl('/admin/users');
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
