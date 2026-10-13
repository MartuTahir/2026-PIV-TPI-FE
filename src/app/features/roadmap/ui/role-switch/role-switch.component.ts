import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { I18nPort, TPipe } from '../../../../core/i18n';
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
  imports: [GenericButton, TPipe],
  selector: 'app-role-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'group',
    '[attr.aria-label]': 'ariaLabel()',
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
          {{ view.icon }} {{ view.label | t }}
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
  private readonly i18n = inject(I18nPort);

  protected readonly ariaLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('roadmapShell.switchView');
  });

  protected readonly views: RoleView[] = [
    { role: 'STUDENT', label: 'roadmapShell.student', icon: '🎓', home: '/roadmap/student' },
    { role: 'TEACHER', label: 'roadmapShell.teacher', icon: '👨‍🏫', home: '/roadmap/teacher' },
  ];

  protected isActive(role: Role): boolean {
    return this.roles.role() === role;
  }

  protected switchTo(view: RoleView): void {
    this.roles.enterAs(view.role);
    void this.router.navigate([view.home]);
  }
}
