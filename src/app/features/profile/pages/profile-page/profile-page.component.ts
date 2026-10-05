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
import { UpdateProfileDetailsRequest } from '../../data-access/profile-details.models';
import { ProfileService } from '../../data-access/profile.service';
import { LinkedProvidersComponent } from '../../ui/linked-providers/linked-providers.component';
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

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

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

/** Profile of the signed-in account. */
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
    LinkedProvidersComponent,
    ProfileDetailsCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-page.component.html',
  styleUrl: './profile-page.component.css',
})
export class ProfilePageComponent {
  private readonly profileService = inject(ProfileService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly permissions = inject(PermissionsService);

  protected readonly me = signal<MeResponse | null | undefined>(undefined);
  protected readonly logoutConfirmOpen = signal(false);
  protected readonly avatarUploading = signal(false);
  protected readonly avatarError = signal<string | null>(null);

  /** The extended profile. A failed load leaves it without a value: its cards are then left out. */
  private readonly detailsResource = this.profileService.profileDetailsResource();
  protected readonly profileDetails = computed(() =>
    this.detailsResource.hasValue() ? this.detailsResource.value() : null,
  );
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
        this.detailsResource.set(details);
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

  protected requestLogout(): void {
    this.logoutConfirmOpen.set(true);
  }

  protected cancelLogout(): void {
    this.logoutConfirmOpen.set(false);
  }

  /** Closes the confirm dialog and ends the session. */
  protected confirmLogout(): void {
    this.logoutConfirmOpen.set(false);
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }
}
