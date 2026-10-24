import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';

import {
  GenericAvatar,
  GenericBadge,
  GenericCard,
  GenericEmptyState,
  GenericPageLoading,
  GenericTitle,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { MiniProfile } from '../../../../core/models/mini-profile.model';
import { PublicProfile } from '../../../../core/models/auth.model';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { AdminUsersService } from '../../../admin/data-access/admin-users.service';
import { countryLabel, timeZoneLabel } from '../../data-access/profile-details.options';
import { ProfileService } from '../../data-access/profile.service';

interface IdentityFact {
  readonly labelKey: string;
  readonly value: string;
}

interface DetailRow {
  readonly label: string;
  readonly value: string;
}

/**
 * What a STUDENT may see of a classmate: `GET /profile/{id}` is closed to them, so the page is
 * built from the mini profile alone, with the fields only staff receive left empty.
 */
function publicProfileFromMini(mini: MiniProfile): PublicProfile {
  return {
    id: mini.id,
    firstNames: mini.firstNames,
    lastNames: mini.lastNames,
    githubUsername: mini.githubUsername ?? undefined,
    avatarUrl: mini.avatarUrl ?? null,
    bannerUrl: mini.bannerUrl ?? null,
    description: mini.description ?? null,
    email: null,
    legajo: null,
    accountStatus: null,
  };
}

function formatDateTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
}

@Component({
  selector: 'app-public-profile-page',
  standalone: true,
  imports: [
    GenericIcon,
    GenericAvatar,
    GenericBadge,
    GenericCard,
    GenericEmptyState,
    GenericPageLoading,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-profile-page.component.html',
  styleUrl: './public-profile-page.component.css',
})
export class PublicProfilePageComponent {
  private readonly router = inject(Router);
  private readonly profileService = inject(ProfileService);
  private readonly miniProfiles = inject(MiniProfileService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly adminUsersService = inject(AdminUsersService, { optional: true });

  /** What the URL carries: the opaque public reference of the account (the id is accepted too). */
  readonly ref = input.required<string>();

  protected readonly avatarError = signal(false);
  protected readonly bannerError = signal(false);
  /** The administrative data (role, student number) could not be read, so the profile is partial. */
  protected readonly adminDataFailed = signal(false);

  // `currentUser().role` keeps the legacy spelling ('student', 'teacher'), not the API's `STUDENT`.
  private readonly viewerIsStudent = computed(
    () => (this.auth.currentUser()?.role ?? '').toUpperCase() === 'STUDENT',
  );

  protected readonly profile = toSignal(
    toObservable(this.ref).pipe(
      switchMap(ref => {
        this.avatarError.set(false);
        this.bannerError.set(false);
        this.adminDataFailed.set(false);
        // Staff get the full profile; a STUDENT is refused it by design, so it is not even asked.
        const publicReq = this.viewerIsStudent()
          ? of(null)
          : this.profileService.getPublicProfile(ref).pipe(catchError(() => of(null)));
        const miniReq = this.miniProfiles.get(ref).pipe(catchError(() => of(null)));
        const adminReq =
          this.adminUsersService && !this.viewerIsStudent()
            ? this.adminUsersService.listUsers({ quiet: true }).pipe(
                catchError((error: unknown) => {
                  // 401/403/404: this viewer is not an administrator, which is expected.
                  const status = error instanceof ApiError ? error.problem.status : 0;
                  this.adminDataFailed.set(![401, 403, 404].includes(status));
                  return of([]);
                }),
              )
            : of([]);

        return forkJoin({ publicProfile: publicReq, mini: miniReq, adminUsers: adminReq }).pipe(
          map(({ publicProfile, mini, adminUsers }) => {
            const base = publicProfile ?? (mini ? publicProfileFromMini(mini) : null);
            if (!base) return null;
            const adminUser = adminUsers.find(u => u.publicRef === ref || u.id === ref);
            return {
              ...base,
              bannerUrl: mini?.bannerUrl ?? null,
              description: base.description ?? mini?.description ?? null,
              role: base.role ?? adminUser?.role,
              createdAt: base.createdAt ?? adminUser?.createdAt,
              legajo: base.legajo ?? adminUser?.legajo ?? null,
              accountStatus: base.accountStatus ?? adminUser?.accountStatus ?? null,
            };
          }),
          catchError(() => of(null)),
        );
      }),
    ),
    { initialValue: undefined },
  );

  protected readonly fullName = computed(() => {
    const p = this.profile();
    return p ? `${p.firstNames} ${p.lastNames}`.trim() : '';
  });

  protected readonly isActive = computed(() => this.profile()?.accountStatus === 'ACTIVE');

  protected readonly facts = computed<IdentityFact[]>(() => {
    const p = this.profile();
    if (!p) return [];
    const facts: IdentityFact[] = [];
    if (p.legajo) {
      facts.push({ labelKey: 'profile.identity.legajo', value: p.legajo });
    }
    if (p.createdAt) {
      facts.push({
        labelKey: 'profile.identity.memberSince',
        value: new Date(p.createdAt).toLocaleDateString('es-AR'),
      });
    }
    return facts;
  });

  protected readonly detailsRows = computed<DetailRow[]>(() => {
    const p = this.profile();
    if (!p) return [];
    // Labels and values go through i18n together, so a row never mixes two languages.
    const t = (key: string): string => this.i18n.t(key);
    const notSet = t('profile.details.notSet');
    const textOrNotSet = (value: string | null | undefined): string =>
      value !== null && value !== undefined && value.trim() !== '' ? value : notSet;
    // Named in the language of the page each time, so a language switch reaches it too.
    const country = p.country ? countryLabel(p.country, this.i18n.locale()) : notSet;
    return [
      { label: t('profile.details.country'), value: country },
      { label: t('profile.details.city'), value: textOrNotSet(p.city) },
      {
        label: t('profile.details.timeZone'),
        value: p.timeZone ? timeZoneLabel(p.timeZone, this.i18n) : notSet,
      },
      {
        label: t('profile.details.emailVisibleToCourse'),
        value: t(p.emailVisibleToCourse ? 'profile.details.yes' : 'profile.details.no'),
      },
    ];
  });

  protected readonly firstAccess = computed(() => formatDateTime(this.profile()?.firstAccessAt));
  protected readonly lastAccess = computed(() => formatDateTime(this.profile()?.lastAccessAt));

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      this.i18n.lang();
      const name = this.fullName() || this.i18n.t('breadcrumb.profile');
      // Only whoever manages users can open the directory: for the rest the trail starts at the profile.
      return this.permissions.can('manageUsers')
        ? [
            { label: this.i18n.t('admin.backoffice.sections.users'), path: '/admin/users' },
            { label: name },
          ]
        : [{ label: name }];
    });
    effect(() => {
      const p = this.profile();
      if (!p?.avatarUrl) {
        this.avatarError.set(false);
        return;
      }
      if (typeof Image !== 'undefined') {
        const img = new Image();
        img.onload = (): void => this.avatarError.set(false);
        img.onerror = (): void => this.avatarError.set(true);
        img.src = p.avatarUrl;
      }
    });
  }
}
