import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';

import { AuthService } from '../../../auth/auth.service';
import { HttpGenericService } from '../../../http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../interceptors/auth.interceptor';
import { ApiResponse } from '../../../models/api-response.model';
import { TokenStoreService } from '../../../services/token-store.service';
import type { HelpMascot, HelpMascotSource } from '../help-hint.models';
import { PetVariant, petSpec } from './help-mascot.catalog';

/** Endpoint confirmed by Roadmap for the student's normalized global pet. */
export const STUDENT_PET_ENDPOINT = '/roadmap/students/me/pet';

/** Payload returned inside `ApiResponse.data` by `GET /api/roadmap/students/me/pet`. */
export interface StudentPetDto {
  readonly pet: string | null;
  readonly color: string | null;
}

/**
 * Normalizes the raw `{ pet, color }` payload from `GET /api/roadmap/students/me/pet` against the
 * closed 20-pet catalog.
 *
 * - `pet` arrives in uppercase (e.g. `'FOX'`, `'CHICKEN'`, `'ROBOT_V2'`).
 * - `color` (`'A' | 'B' | null`) only applies to `'CHICKEN'` and `'ROBOT'`.
 * - Any `null`, `'NONE'`, empty, or legacy value (`'DOG'`, `'FROG'`, `'DRAGONFLY'`, `'SALAMANDER'`)
 *   falls back to `null` ("no mascot").
 */
export function normalizeStudentPet(dto: StudentPetDto | null | undefined): HelpMascot | null {
  const rawPet = dto?.pet?.trim().toLowerCase();
  if (!rawPet || rawPet === 'none') return null;

  const rawColor = dto?.color?.trim().toUpperCase();
  const variant: PetVariant | undefined =
    rawColor === 'B' ? 'B' : rawColor === 'A' ? 'A' : undefined;

  const spec = petSpec(rawPet, variant);
  if (!spec) return null;

  return spec.variant ? { kind: rawPet, variant: spec.variant } : { kind: rawPet };
}

/**
 * Lazily fetches and caches the authenticated student's equipped pet from
 * `GET /api/roadmap/students/me/pet` the first time a help popover is opened.
 *
 * Guards root service injections behind optional `HttpClient` so unit tests that render
 * `<app-help-hint>` without HTTP or auth providers work with zero extra setup.
 */
@Injectable({ providedIn: 'root' })
export class HelpMascotSourceService implements HelpMascotSource {
  private readonly httpClient = inject(HttpClient, { optional: true });
  private readonly http = this.httpClient ? inject(HttpGenericService, { optional: true }) : null;
  private readonly tokenStore = this.httpClient
    ? inject(TokenStoreService, { optional: true })
    : null;
  private readonly auth = this.httpClient ? inject(AuthService, { optional: true }) : null;

  private readonly _mascot = signal<HelpMascot | null>(null);
  readonly mascot = this._mascot.asReadonly();

  private loadedKey: string | null = null;
  private inFlight = false;

  constructor() {
    effect(() => {
      const userId = this.currentUserKey();
      if (this.loadedKey !== null && this.loadedKey !== userId) {
        this.loadedKey = null;
        this.inFlight = false;
        this._mascot.set(null);
      }
    });
  }

  /**
   * Fetches the student's pet if not yet loaded for the active session.
   * Does nothing for non-students or when `HttpClient` is not provided in a test.
   */
  load(): void {
    if (!this.http || !this.isStudent()) {
      this._mascot.set(null);
      return;
    }

    const key = this.currentUserKey();
    if (this.inFlight || (this.loadedKey !== null && this.loadedKey === key)) {
      return;
    }

    this.inFlight = true;
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    this.http.get<ApiResponse<StudentPetDto>>(STUDENT_PET_ENDPOINT, { context }).subscribe({
      next: response => {
        this.inFlight = false;
        if (this.currentUserKey() !== key || !this.isStudent()) {
          this._mascot.set(null);
          return;
        }
        this.loadedKey = key;
        this._mascot.set(normalizeStudentPet(response?.data));
      },
      error: () => {
        this.inFlight = false;
        this._mascot.set(null);
      },
    });
  }

  private isStudent(): boolean {
    if (this.tokenStore?.roles().includes('STUDENT')) return true;
    const authRole = this.auth?.roles()?.toLowerCase();
    return authRole === 'student';
  }

  private currentUserKey(): string {
    return this.tokenStore?.userId() ?? this.auth?.currentUser()?.id ?? 'student';
  }
}
