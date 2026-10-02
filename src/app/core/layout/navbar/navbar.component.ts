import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { GenericNavbar, GenericNavItem } from '@2026-p4-fe/ui';
import { NotificationBellComponent } from '../../../features/notifications/ui/notification-bell/notification-bell.component';
import { PermissionsService } from '../../services/permissions.service';

/**
 * Main application navbar. Integrates the arcade neon `GenericNavbar` from `@2026-p4-fe/ui`,
 * rendering feature navigation items with arcade icons, a reactive active route indicator,
 * theme toggle, and responsive mobile panel.
 */
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [GenericNavbar, NotificationBellComponent],
  template: `
    <generic-navbar
      brandLabel="TPI 2026"
      [items]="items()"
      [activeId]="activeId()"
      (itemClick)="onItemClick($event)"
    >
      <app-notification-bell account />
    </generic-navbar>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        max-width: 100vw;
        overflow-x: clip;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavbarComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissions = inject(PermissionsService);

  /** Active route id tracked for highlighting in the navbar. */
  readonly activeId = signal<string>(this.router.url);

  /** One link per feature with neon arcade icons matching the design system. */
  readonly items = computed<GenericNavItem[]>(() => {
    const list: GenericNavItem[] = [
      { id: '/dashboard', label: 'Dashboard', icon: 'star' },
      { id: '/courses', label: 'Courses', icon: 'scroll' },
      { id: '/challenges', label: 'Challenges', icon: 'fire' },
      { id: '/ai-tutor', label: 'AI Tutor', icon: 'quiz' },
      { id: '/accounting', label: 'Accounting', icon: 'coin' },
      { id: '/marketplace', label: 'Marketplace', icon: 'chest' },
      { id: '/roadmap', label: 'Roadmap', icon: 'scroll' },
      { id: '/ranking', label: 'Ranking', icon: 'trophy' },
      { id: '/chat', label: 'Chat', icon: 'chat' },
      { id: '/surveys', label: 'Surveys', icon: 'quiz' },
    ];
    if (this.permissions.can('manageUsers')) {
      list.push({ id: '/admin', label: 'Admin', icon: 'lock' });
    }
    list.push({ id: '/profile', label: 'Profile', icon: 'user' });
    return list;
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(event => {
        this.activeId.set(event.urlAfterRedirects || event.url);
      });
  }

  /** Navigates to the selected feature route. */
  onItemClick(item: GenericNavItem): void {
    void this.router.navigateByUrl(item.id);
  }
}
