import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';

import { RoadmapRoleService, Role } from '../../data-access/session/roadmap-role.service';

import { GenericButton } from '@2026-p4-fe/ui';

interface RoleView {
  role: Role;
  label: string;
  icon: string;
  home: string;
}

/** Top-bar buttons that switch between the student and the teacher view (teachers and admins only). */
@Component({
  imports: [GenericButton],
  selector: 'app-role-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'group',
    'aria-label': 'Cambiar de vista',
  },
  template: `
    @if (roles.canSwitch()) {
      @for (view of views; track view.role) {
        <generic-button
          size="sm"
          [variant]="isActive(view.role) ? 'cyan' : 'ghost'"
          [attr.aria-pressed]="isActive(view.role)"
          (click)="switchTo(view)"
        >
          {{ view.icon }} {{ view.label }}
        </generic-button>
      }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }
  `,
})
export class RoleSwitchComponent {
  protected readonly roles = inject(RoadmapRoleService);
  private readonly router = inject(Router);

  protected readonly views: RoleView[] = [
    { role: 'STUDENT', label: 'Alumno', icon: '🎓', home: '/roadmap/student' },
    { role: 'TEACHER', label: 'Profesor', icon: '👨‍🏫', home: '/roadmap/teacher' },
  ];

  protected isActive(role: Role): boolean {
    return this.roles.role() === role;
  }

  protected switchTo(view: RoleView): void {
    this.roles.enterAs(view.role);
    void this.router.navigate([view.home]);
  }
}
