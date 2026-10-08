import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericInput,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { RoleLabelPipe } from '../../../../core/utils/role-label.pipe';
import { AdminUsersService } from '../../data-access/admin-users.service';

@Component({
  selector: 'app-users-list-page',
  standalone: true,
  imports: [
    RouterLink,
    RoleLabelPipe,
    GenericSpinner,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericInput,
    GenericTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users-list-page.component.html',
  styleUrl: './users-list-page.component.css',
})
export class UsersListPageComponent {
  private readonly adminService = inject(AdminUsersService);
  protected readonly perms = inject(PermissionsService);
  protected readonly search = signal('');
  protected readonly users = toSignal(
    this.adminService.listUsers().pipe(catchError(() => of(null))),
    {
      initialValue: undefined,
    },
  );

  protected readonly filtered = computed(() => {
    const list = this.users();
    if (!list) return list;
    const q = this.search().trim().toLowerCase();
    if (!q) return list;
    return list.filter(u => `${u.firstNames} ${u.lastNames} ${u.email}`.toLowerCase().includes(q));
  });
}
