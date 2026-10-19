import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { primaryRole } from '../../../../core/layout/navigation/navigation';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { DashboardService } from '../../data-access/dashboard.service';
import { ProfessorHomeComponent } from '../../ui/professor-home/professor-home.component';
import { StudentHomeComponent } from '../../ui/student-home/student-home.component';

/** Role-specific home inside the application's existing rail, topbar and theme. */
@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericText,
    GenericTitle,
    ProfessorHomeComponent,
    StudentHomeComponent,
    TPipe,
  ],
  template: `
    <div class="home">
      <header class="home-head">
        <div class="home-titles">
          <generic-title [level]="1">{{ greeting() }}</generic-title>
          <generic-text [muted]="true">
            {{
              (role() === 'STUDENT'
                ? 'homeSummary.student.subtitle'
                : 'homeSummary.professor.subtitle'
              ) | t
            }}
          </generic-text>
        </div>
        <a genericButton variant="ghost" size="sm" routerLink="/courses">
          {{ 'dashboard.viewCourses' | t }}
        </a>
      </header>

      @if (cohortsResource.isLoading()) {
        <div class="loading" [attr.aria-busy]="true">
          <generic-skeleton variant="card" />
          <generic-skeleton variant="card" />
        </div>
      } @else if (cohortsResource.error()) {
        <generic-callout tone="danger" [title]="'dashboard.loadErrorTitle' | t">
          <p>{{ 'dashboard.loadErrorHint' | t }}</p>
          <generic-button variant="ghost" size="sm" (click)="cohortsResource.reload()">
            {{ 'dashboard.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (role() === 'STUDENT') {
        <app-student-home
          [cohorts]="cohortsResource.value()?.content ?? []"
          [totalCourses]="cohortsResource.value()?.totalElements ?? 0"
        />
      } @else if (role() === 'PROFESSOR') {
        <app-professor-home
          [cohorts]="cohortsResource.value()?.content ?? []"
          [totalCourses]="cohortsResource.value()?.totalElements ?? 0"
        />
      } @else {
        <generic-empty-state
          [title]="'dashboard.emptyTitle' | t"
          [description]="'dashboard.emptyDescription' | t"
        />
      }
    </div>
  `,
  styleUrl: './dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPageComponent {
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly i18n = inject(I18nPort);
  readonly role = computed(() => primaryRole(this.tokenStore.roles()));
  readonly cohortsResource = inject(DashboardService).activeCohorts(
    () => this.role() === 'STUDENT' || this.role() === 'PROFESSOR',
  );

  readonly greeting = computed(() => {
    this.i18n.lang();
    const user = this.auth.currentUser();
    if (!user) return this.i18n.t('dashboard.greeting');
    return this.i18n.t('dashboard.greetingNamed', { name: `${user.firstName} ${user.lastName}` });
  });
}
