import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { catchError, of } from 'rxjs';

import {
  AppearanceName,
  AppearanceService,
  GenericBadge,
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericModal,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
  GenericTabItem,
  GenericTabs,
  ThemeName,
  ThemeService,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { LanguageSwitcherComponent } from '../../../../core/layout/language-switcher/language-switcher.component';
import { NAVIGATION_BY_ROLE, primaryRole } from '../../../../core/layout/navigation/navigation';
import { MeResponse, TermsOfService } from '../../../../core/models/auth.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import { ProfileService, StudentEnrollment } from '../../data-access/profile.service';
import { ProfileCoursesPanelComponent } from '../../ui/profile-courses-panel/profile-courses-panel.component';
import { ProfileGithubPanelComponent } from '../../ui/profile-github-panel/profile-github-panel.component';
import { ProfileIdentityComponent } from '../../ui/profile-identity/profile-identity.component';

/** i18n keys of the GitHub errors the backend can explain. */
const GIT_ERROR_KEYS: Record<string, string> = {
  'provider-not-linked': 'profile.github.errors.notLinked',
  'provider-not-supported': 'profile.github.errors.notSupported',
  'provider-unavailable': 'profile.github.errors.unavailable',
};

/**
 * Own profile, with one layout per role (student, professor, gestor/admin): identity
 * card, then tabs for the account (role shortcuts + GitHub, DEC-GL-15 §9.3), the
 * appearance and the security of the session.
 */
@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericBreadcrumb,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericModal,
    GenericSegmented,
    GenericSpinner,
    GenericTabs,
    TPipe,
    LanguageSwitcherComponent,
    ProfileIdentityComponent,
    ProfileGithubPanelComponent,
    ProfileCoursesPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-page.component.html',
  styleUrls: ['./profile-page.component.css', '../../ui/profile-panel.css'],
})
export class ProfilePageComponent {
  private readonly profileService = inject(ProfileService);
  private readonly gitLinks = inject(GitLinkService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly themeService = inject(ThemeService);
  private readonly appearanceService = inject(AppearanceService);
  readonly permissions = inject(PermissionsService);

  protected readonly me = signal<MeResponse | null | undefined>(undefined);
  protected readonly linkedAt = signal<string | null>(null);
  /** Inline confirmation, not a flow: unlink asks for no password (§9.3). */
  protected readonly confirmingUnlink = signal(false);
  protected readonly busy = signal(false);
  protected readonly gitError = signal<string | null>(null);

  /** Student enrollments: `undefined` until loaded, `null` if the request failed. */
  protected readonly enrollments = signal<StudentEnrollment[] | null | undefined>(undefined);
  protected readonly enrollmentsLoading = signal(false);
  /** Pending whitelist requests for admins; `null` while unknown. */
  protected readonly pendingRequests = signal<number | null>(null);

  protected readonly termsOpen = signal(false);
  /** Terms text: `undefined` until loaded, `null` if the request failed. */
  protected readonly terms = signal<TermsOfService | null | undefined>(undefined);

  /** Active tab id: 'account', 'appearance' or 'security' (as in the redesign mock). */
  protected readonly activeTab = signal('account');
  protected readonly theme = this.themeService.theme;
  protected readonly appearance = this.appearanceService.appearance;

  protected readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'account', label: this.i18n.t('profile.tabs.account') },
      { id: 'appearance', label: this.i18n.t('profile.tabs.appearance') },
      { id: 'security', label: this.i18n.t('profile.tabs.security') },
    ];
  });

  protected readonly breadcrumb = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    return [{ id: 'profile', label: this.i18n.t('navbar.account.profile') }];
  });

  protected readonly activeTabLabel = computed(
    () => this.tabs().find(tab => tab.id === this.activeTab())?.label ?? '',
  );

  protected readonly themeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'dark', label: this.i18n.t('auth.stage.dark') },
      { value: 'light', label: this.i18n.t('auth.stage.light') },
    ];
  });

  protected readonly appearanceOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'arcade', label: this.i18n.t('auth.stage.arcade') },
      { value: 'sober', label: this.i18n.t('auth.stage.fabio') },
    ];
  });

  constructor() {
    this.reload();
  }

  protected setTheme(theme: string): void {
    this.themeService.set(theme as ThemeName);
  }

  protected setAppearance(appearance: string): void {
    this.appearanceService.set(appearance as AppearanceName);
  }

  private reload(): void {
    this.profileService
      .me()
      .pipe(catchError(() => of(null)))
      .subscribe(me => {
        this.me.set(me);
        if (me?.role === 'STUDENT') this.loadEnrollments();
      });

    if (this.permissions.can('manageWhitelist')) {
      this.profileService
        .whitelistRequests()
        .pipe(catchError(() => of(null)))
        .subscribe(requests =>
          this.pendingRequests.set(
            requests ? requests.filter(request => request.status === 'PENDING').length : null,
          ),
        );
    }

    this.gitLinks
      .list()
      .pipe(catchError(() => of([])))
      .subscribe(links => {
        const github = links.find(l => l.provider === 'GITHUB');
        this.linkedAt.set(
          github?.linkedAt ? new Date(github.linkedAt).toLocaleDateString('es-AR') : null,
        );
      });
  }

  private loadEnrollments(): void {
    this.enrollmentsLoading.set(true);
    this.profileService
      .myEnrollments()
      .pipe(catchError(() => of(null)))
      .subscribe(enrollments => {
        this.enrollments.set(enrollments);
        this.enrollmentsLoading.set(false);
      });
  }

  /** The breadcrumb's home is the first destination of the role (its home in the shell). */
  protected goHome(): void {
    const current = this.me()?.role;
    const role = primaryRole(current ? [current] : []);
    void this.router.navigateByUrl(NAVIGATION_BY_ROLE[role].primary[0]?.path ?? '/dashboard');
  }

  protected openCourse(cohortId: string): void {
    void this.router.navigate(['/courses', cohortId]);
  }

  /** Opens the terms in a modal, loading their text the first time. */
  protected openTerms(): void {
    this.termsOpen.set(true);
    if (this.terms()) return;
    this.terms.set(undefined);
    this.authService
      .terms()
      .pipe(catchError(() => of(null)))
      .subscribe(terms => this.terms.set(terms));
  }

  private gitErrorMessage(error: unknown, fallbackKey: string): string {
    const key =
      error instanceof ApiError && error.slug
        ? (GIT_ERROR_KEYS[error.slug] ?? fallbackKey)
        : fallbackKey;
    return this.i18n.t(key);
  }

  /** Same start as onboarding; the callback sends back to /profile (§9.4). */
  protected linkGithub(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.gitError.set(null);
    this.gitLinks.start('GITHUB').subscribe({
      next: res => {
        this.gitLinks.rememberReturn('profile');
        window.location.assign(res.authorizationUrl);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.gitError.set(this.gitErrorMessage(error, 'profile.github.errors.linkFailed'));
      },
    });
  }

  protected unlinkGithub(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.gitError.set(null);
    this.gitLinks.unlink('GITHUB').subscribe({
      next: () => {
        this.busy.set(false);
        this.confirmingUnlink.set(false);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirmingUnlink.set(false);
        this.gitError.set(this.gitErrorMessage(error, 'profile.github.errors.unlinkFailed'));
      },
    });
  }

  /** Triggers the logout process. */
  logout(): void {
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }
}
