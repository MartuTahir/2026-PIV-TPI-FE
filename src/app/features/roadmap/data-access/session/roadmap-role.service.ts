import { computed, inject, Injectable, signal } from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';

/** View a roadmap page is rendered for. */
export type Role = 'TEACHER' | 'STUDENT';

/**
 * Role the roadmap pages are rendered for.
 *
 * The real role comes from the session (`AuthService`). Teachers, gestores and admins can preview the
 * student view from the top bar; that choice only lives in memory and is never persisted, so it
 * is not an authorization decision: the back end still decides what each session can do.
 */
@Injectable({ providedIn: 'root' })
export class RoadmapRoleService {
  private readonly auth = inject(AuthService);
  private readonly previewRole = signal<Role | null>(null);

  /** Role of the session, mapped to the two views of the roadmap. */
  private readonly sessionRole = computed<Role>(() => {
    const role = this.auth.roles();
    return role === 'teacher' || role === 'admin' || role === 'gestor' ? 'TEACHER' : 'STUDENT';
  });

  /** Role the pages render for: the previewed one, if any, or the session's. */
  readonly role = computed<Role>(() => this.previewRole() ?? this.sessionRole());

  /** Only teachers and admins can switch between the teacher and the student view. */
  readonly canSwitch = computed(() => this.sessionRole() === 'TEACHER');

  /** Switches the view. A student session cannot leave the student view. */
  enterAs(role: Role): void {
    if (role === 'TEACHER' && !this.canSwitch()) return;
    this.previewRole.set(role);
  }
}
