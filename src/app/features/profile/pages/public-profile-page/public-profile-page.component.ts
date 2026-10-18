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
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericCard,
  GenericSpinner,
  GenericTitle,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AdminUsersService } from '../../../admin/data-access/admin-users.service';
import { countryOptions } from '../../data-access/profile-details.options';
import { ProfileService } from '../../data-access/profile.service';

interface IdentityFact {
  readonly labelKey: string;
  readonly value: string;
}

interface DetailRow {
  readonly label: string;
  readonly value: string;
}

const NOT_SET = 'Sin especificar';

function textOrNotSet(value: string | null | undefined): string {
  return value !== null && value !== undefined && value.trim() !== '' ? value : NOT_SET;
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
    GenericBreadcrumb,
    GenericCard,
    GenericSpinner,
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
  private readonly adminUsersService = inject(AdminUsersService, { optional: true });
  private readonly countries = countryOptions();

  readonly id = input.required<string>();

  protected readonly avatarError = signal(false);
  protected readonly bannerError = signal(false);

  protected readonly profile = toSignal(
    toObservable(this.id).pipe(
      switchMap(id => {
        this.avatarError.set(false);
        this.bannerError.set(false);
        const publicReq = this.profileService.getPublicProfile(id).pipe(catchError(() => of(null)));
        const bannerReq = this.profileService
          .getPublicProfileBanner(id)
          .pipe(catchError(() => of(null)));
        const adminReq = this.adminUsersService
          ? this.adminUsersService.listUsers().pipe(catchError(() => of([])))
          : of([]);

        return forkJoin({ publicProfile: publicReq, banner: bannerReq, adminUsers: adminReq }).pipe(
          map(({ publicProfile, banner, adminUsers }) => {
            if (!publicProfile) return null;
            const adminUser = adminUsers.find(u => u.id === id);
            return {
              ...publicProfile,
              bannerUrl: banner?.bannerUrl ?? null,
              role: publicProfile.role ?? adminUser?.role,
              createdAt: publicProfile.createdAt ?? adminUser?.createdAt,
              legajo: publicProfile.legajo ?? adminUser?.legajo ?? null,
              accountStatus: publicProfile.accountStatus ?? adminUser?.accountStatus ?? null,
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

  protected readonly breadcrumb = computed<GenericBreadcrumbItem[]>(() => {
    const currentName = this.fullName() || 'Perfil';
    return [
      { id: 'users', label: 'Usuarios' },
      { id: 'profile', label: currentName },
    ];
  });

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
    const country = this.countries.find(option => option.value === p.country);
    return [
      { label: 'País', value: country?.label ?? p.country ?? NOT_SET },
      { label: 'Ciudad', value: textOrNotSet(p.city) },
      { label: 'Zona horaria', value: p.timeZone ? p.timeZone.replace(/_/g, ' ') : NOT_SET },
      {
        label: 'Email visible para el curso',
        value: p.emailVisibleToCourse ? 'Sí' : 'No',
      },
    ];
  });

  protected readonly firstAccess = computed(() => formatDateTime(this.profile()?.firstAccessAt));
  protected readonly lastAccess = computed(() => formatDateTime(this.profile()?.lastAccessAt));

  constructor() {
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

  protected goHome(): void {
    void this.router.navigateByUrl('/dashboard');
  }

  protected onBreadcrumbClick(item: GenericBreadcrumbItem): void {
    if (item.id === 'users') {
      void this.router.navigateByUrl('/admin/users');
    }
  }
}
