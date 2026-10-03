import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Observable, catchError, of, switchMap } from 'rxjs';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericModal,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { MeResponse } from '../../../../core/models/auth.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import { ProfileService } from '../../data-access/profile.service';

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

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

const UNLINK_COPY: Record<string, string> = {
  'provider-not-linked': 'No hay una cuenta de GitHub para desvincular.',
  'provider-not-supported': 'GitHub no está disponible ahora.',
  'provider-unavailable': 'GitHub no respondió. Probá de nuevo en unos minutos.',
};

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
    GenericModal,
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
  protected readonly logoutConfirmOpen = signal(false);
  protected readonly avatarUploading = signal(false);
  protected readonly avatarError = signal<string | null>(null);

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

  /** Client-side checks are UX only; users-service is the authority. */
  protected onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.avatarUploading()) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      this.avatarError.set('Elegí una imagen JPG, PNG o WebP.');
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      this.avatarError.set('La imagen no puede pesar más de 5 MB.');
      return;
    }
    this.runAvatar(
      this.profileService.uploadAvatar(file),
      'No pudimos subir la foto. Probá de nuevo.',
    );
  }

  protected removeAvatar(): void {
    if (this.avatarUploading()) return;
    this.runAvatar(
      this.profileService.deleteAvatar().pipe(switchMap(() => this.profileService.me())),
      'No pudimos quitar la foto. Probá de nuevo.',
    );
  }

  private runAvatar(request: Observable<MeResponse>, errorCopy: string): void {
    this.avatarUploading.set(true);
    this.avatarError.set(null);
    request.subscribe({
      next: me => {
        this.avatarUploading.set(false);
        this.me.set(me);
      },
      error: () => {
        this.avatarUploading.set(false);
        this.avatarError.set(errorCopy);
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

  protected requestLogout(): void {
    this.logoutConfirmOpen.set(true);
  }

  protected cancelLogout(): void {
    this.logoutConfirmOpen.set(false);
  }

  /**
   * Triggers the logout process.
   */
  protected confirmLogout(): void {
    this.logoutConfirmOpen.set(false);
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }
}
