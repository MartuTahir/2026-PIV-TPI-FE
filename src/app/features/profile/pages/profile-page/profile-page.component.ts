import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { MeResponse } from '../../../../core/models/auth.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import {
  ProfileDetails,
  UpdateProfileDetailsRequest,
} from '../../data-access/profile-details.models';
import { ProfileService } from '../../data-access/profile.service';
import { ProfileDetailsCardComponent } from '../../ui/profile-details-card/profile-details-card.component';

const ROLE_LABEL: Record<string, string> = {
  STUDENT: 'Estudiante',
  PROFESSOR: 'Profesor',
  GESTOR: 'Gestor',
  ADMIN: 'Administrador',
};

const STATUS_LABEL: Record<string, string> = {
  PENDING_EMAIL: 'Email pendiente de verificación',
  PENDING_COURSE: 'Padrón pendiente de validación',
  ACTIVE: 'Cuenta activa',
  DEACTIVATED: 'Cuenta desactivada',
};

const UNLINK_COPY: Record<string, string> = {
  'provider-not-linked': 'No hay una cuenta de GitHub para desvincular.',
  'provider-not-supported': 'GitHub no está disponible ahora.',
  'provider-unavailable': 'GitHub no respondió. Probá de nuevo en unos minutos.',
};

const DETAILS_ERROR_COPY: Record<string, string> = {
  validation: 'Revisá los datos: algún campo no es válido.',
};

/** Local date and time, or `null` when the value is missing or unparsable. */
function formatDateTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Profile: unlink / re-link the GitHub account (DEC-GL-15, §9.3). */
@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericSpinner,
    GenericBadge,
    GenericCard,
    GenericButton,
    GenericTitle,
    GenericAvatar,
    ProfileDetailsCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-page.component.html',
  styleUrl: './profile-page.component.css',
})
export class ProfilePageComponent {
  private readonly profileService = inject(ProfileService);
  private readonly gitLinks = inject(GitLinkService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly permissions = inject(PermissionsService);

  protected readonly me = signal<MeResponse | null | undefined>(undefined);
  protected readonly linkedAt = signal<string | null>(null);
  /** Inline confirmation, not a flow: unlink asks for no password (§9.3). */
  protected readonly confirmingUnlink = signal(false);
  protected readonly busy = signal(false);
  protected readonly gitError = signal<string | null>(null);

  /** `null` when the extended profile failed to load: its sections are then left out. */
  protected readonly profileDetails = signal<ProfileDetails | null>(null);
  protected readonly editingDetails = signal(false);
  protected readonly savingDetails = signal(false);
  protected readonly detailsError = signal<string | null>(null);

  protected readonly firstAccess = computed(() =>
    formatDateTime(this.profileDetails()?.firstAccessAt),
  );
  protected readonly lastAccess = computed(() =>
    formatDateTime(this.profileDetails()?.lastAccessAt),
  );

  protected readonly details = computed(() => {
    const me = this.me();
    if (!me) return [];
    const rows: { label: string; value: string }[] = [];
    if (me.legajo) rows.push({ label: 'Legajo', value: me.legajo });
    if (me.role === 'STUDENT' && !me.legajo) rows.push({ label: 'Legajo', value: '—' });
    if (me.createdAt)
      rows.push({
        label: 'Miembro desde',
        value: new Date(me.createdAt).toLocaleDateString('es-AR'),
      });
    if (me.termsVersion)
      rows.push({ label: 'Términos aceptados', value: `Versión ${me.termsVersion}` });
    return rows;
  });

  constructor() {
    this.reload();
  }

  protected readonly roleLabel = (r: string): string => ROLE_LABEL[r] ?? r;
  protected readonly statusLabel = (s: string): string => STATUS_LABEL[s] ?? s;
  protected readonly statusIsActive = (s: string): boolean => s === 'ACTIVE';

  private reload(): void {
    this.profileService
      .me()
      .pipe(catchError(() => of(null)))
      .subscribe(me => this.me.set(me));
    this.profileService
      .getProfileDetails()
      .pipe(catchError(() => of(null)))
      .subscribe(details => this.profileDetails.set(details));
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

  protected startEditingDetails(): void {
    this.detailsError.set(null);
    this.editingDetails.set(true);
  }

  protected cancelEditingDetails(): void {
    if (this.savingDetails()) return;
    this.editingDetails.set(false);
  }

  protected saveDetails(body: UpdateProfileDetailsRequest): void {
    if (this.savingDetails()) return;
    this.savingDetails.set(true);
    this.detailsError.set(null);
    this.profileService.updateProfileDetails(body).subscribe({
      next: details => {
        this.profileDetails.set(details);
        this.savingDetails.set(false);
        this.editingDetails.set(false);
      },
      error: (error: unknown) => {
        this.savingDetails.set(false);
        this.detailsError.set(
          error instanceof ApiError && error.slug && DETAILS_ERROR_COPY[error.slug]
            ? DETAILS_ERROR_COPY[error.slug]
            : 'No pudimos guardar los cambios. Probá de nuevo.',
        );
      },
    });
  }

  /** Same start as onboarding; the callback sends back to /perfil (§9.4). */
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
        this.gitError.set(
          error instanceof ApiError && error.slug && UNLINK_COPY[error.slug]
            ? UNLINK_COPY[error.slug]
            : 'No pudimos iniciar la vinculación. Probá de nuevo.',
        );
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
        this.gitError.set(
          error instanceof ApiError && error.slug && UNLINK_COPY[error.slug]
            ? UNLINK_COPY[error.slug]
            : 'No pudimos desvincular la cuenta. Probá de nuevo.',
        );
      },
    });
  }

  /**
   * Triggers the logout process.
   */
  logout(): void {
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }
}
