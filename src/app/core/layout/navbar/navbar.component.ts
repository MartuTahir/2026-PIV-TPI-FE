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
import { I18nPort } from '../../i18n';
import { PermissionsService } from '../../services/permissions.service';
import { LanguageSwitcherComponent } from '../language-switcher/language-switcher.component';

/**
 * Main application navbar. Integrates the arcade neon `GenericNavbar` from `@2026-p4-fe/ui`,
 * rendering feature navigation items with arcade icons, a reactive active route indicator,
 * theme toggle, and responsive mobile panel.
 */
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [GenericNavbar, LanguageSwitcherComponent],
  template: `
    <generic-navbar
      brandLabel="TPI 2026"
      [items]="items()"
      [activeId]="activeId()"
      (itemClick)="onItemClick($event)"
    >
      <app-language-switcher account />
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
  private readonly i18n = inject(I18nPort);

  /** Active route id tracked for highlighting in the navbar. */
  readonly activeId = signal<string>(this.router.url);

  /** One link per feature with neon arcade icons matching the design system. */
  readonly items = computed<GenericNavItem[]>(() => {
    this.i18n.lang();
    const list: GenericNavItem[] = [
      { id: '/dashboard', label: this.i18n.t('navbar.items.dashboard'), icon: 'star' },
      { id: '/courses', label: this.i18n.t('navbar.items.courses'), icon: 'scroll' },
      { id: '/challenges', label: this.i18n.t('navbar.items.challenges'), icon: 'fire' },
      { id: '/ai-tutor', label: this.i18n.t('navbar.items.aiTutor'), icon: 'quiz' },
      { id: '/accounting', label: this.i18n.t('navbar.items.accounting'), icon: 'coin' },
      { id: '/marketplace', label: this.i18n.t('navbar.items.marketplace'), icon: 'chest' },
      { id: '/roadmap', label: this.i18n.t('navbar.items.roadmap'), icon: 'scroll' },
      { id: '/ranking', label: this.i18n.t('navbar.items.ranking'), icon: 'trophy' },
      { id: '/chat', label: this.i18n.t('navbar.items.chat'), icon: 'chat' },
      { id: '/notifications', label: this.i18n.t('navbar.items.notifications'), icon: 'bell' },
      { id: '/surveys', label: this.i18n.t('navbar.items.surveys'), icon: 'quiz' },
    ];
    if (this.permissions.can('manageUsers')) {
      list.push({ id: '/admin', label: this.i18n.t('navbar.items.admin'), icon: 'lock' });
    }
    list.push({ id: '/profile', label: this.i18n.t('navbar.items.profile'), icon: 'user' });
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
