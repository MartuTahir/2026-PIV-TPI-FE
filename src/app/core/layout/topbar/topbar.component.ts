import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  AppearanceName,
  AppearanceService,
  GenericIconButton,
  GenericSegmented,
  GenericSegmentedOption,
  ThemeService,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../i18n';
import { Role } from '../../models/auth.model';
import { NotificationBellComponent } from '../../../features/notifications/ui/notification-bell/notification-bell.component';
import { LanguageSwitcherComponent } from '../language-switcher/language-switcher.component';
import { CHAT_ITEM, ROLES_WITH_CHAT } from '../navigation/navigation';

/** Who is signed in, as the topbar shows it. */
export interface TopbarUser {
  readonly firstName: string;
  readonly lastName: string;
  readonly role: Role;
  readonly legajo?: string | null;
}

/**
 * Top bar of the shell: brand (only where the rail is hidden), notifications and the
 * account menu with the appearance switches, language and sign out.
 */
@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [
    RouterLink,
    GenericIconButton,
    GenericSegmented,
    LanguageSwitcherComponent,
    NotificationBellComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './topbar.component.html',
  styleUrl: './topbar.component.css',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeMenu(true)',
  },
})
export class TopbarComponent {
  private readonly themeService = inject(ThemeService);
  private readonly appearanceService = inject(AppearanceService);
  private readonly i18n = inject(I18nPort);

  readonly user = input<TopbarUser | null>(null);
  readonly homePath = input('/dashboard');
  readonly signOut = output<void>();

  private readonly account = viewChild.required<ElementRef<HTMLElement>>('account');
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly chat = CHAT_ITEM;
  protected readonly hasChat = computed(() => {
    const role = this.user()?.role;
    return role !== undefined && ROLES_WITH_CHAT.includes(role);
  });

  protected readonly menuOpen = signal(false);
  protected readonly theme = this.themeService.theme;
  protected readonly appearance = this.appearanceService.appearance;

  protected readonly fullName = computed(() => {
    const user = this.user();
    return user ? `${user.firstName} ${user.lastName}`.trim() : '';
  });

  /** "Matías P." */
  protected readonly shortName = computed(() => {
    const user = this.user();
    if (!user) return '';
    const initial = user.lastName.charAt(0);
    return initial ? `${user.firstName} ${initial}.` : user.firstName;
  });

  protected readonly initials = computed(() => {
    const user = this.user();
    if (!user) return '';
    return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();
  });

  protected readonly isStudent = computed(() => this.user()?.role === 'STUDENT');

  protected readonly legajo = computed(() => this.user()?.legajo ?? null);

  protected readonly roleKey = computed(() => `navbar.roles.${this.user()?.role ?? 'STUDENT'}`);

  protected readonly appearanceOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'arcade', label: this.i18n.t('auth.stage.arcade') },
      { value: 'sober', label: this.i18n.t('navbar.account.sober') },
    ];
  });

  protected toggleMenu(): void {
    this.menuOpen.update(open => !open);
  }

  /** Closes the menu; with `restoreFocus`, focus goes back to the button that opened it. */
  closeMenu(restoreFocus = false): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (restoreFocus) this.trigger().nativeElement.focus();
  }

  onDocumentClick(event: Event): void {
    if (!this.account().nativeElement.contains(event.target as Node)) this.closeMenu();
  }

  protected toggleTheme(): void {
    this.themeService.set(this.theme() === 'dark' ? 'light' : 'dark');
  }

  protected setAppearance(appearance: string): void {
    this.appearanceService.set(appearance as AppearanceName);
  }

  protected onSignOut(): void {
    this.closeMenu();
    this.signOut.emit();
  }
}
