import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { isObservable } from 'rxjs';

import { readModularConfig } from '../../../../features/harbor/data-access/avatar-config';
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
 * Reads the pet equipped in the local avatar configuration (`localStorage`), if present.
 * - Returns `undefined` if no local configuration is stored.
 * - Returns `null` if the config has no pet, has `'none'`, or points to an unknown pet.
 * - Returns `{ kind, variant? }` if the pet belongs to the 20-pet catalog.
 */
export function readLocalStudentPet(): HelpMascot | null | undefined {
  const config = readModularConfig();
  if (!config) return undefined;
  const rawPet = config.pet?.trim().toLowerCase();
  if (!rawPet || rawPet === 'none') return null;

  let variant: PetVariant | undefined;
  if (rawPet === 'chicken') {
    variant = config.chickenVariant?.trim().toUpperCase() === 'B' ? 'B' : 'A';
  } else if (rawPet === 'robot') {
    variant = config.robotVariant?.trim().toUpperCase() === 'B' ? 'B' : 'A';
  }

  const spec = petSpec(rawPet, variant);
  if (!spec) return null;
  return spec.variant ? { kind: rawPet, variant: spec.variant } : { kind: rawPet };
}

/**
 * Fetches and caches the authenticated student's equipped pet from
 * `GET /api/roadmap/students/me/pet`, once per user, when the first help of the page is shown.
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

  private readonly _mascot = signal<HelpMascot | null>(readLocalStudentPet() ?? null);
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
   * Synchronizes the student's equipped pet:
   * 1. Immediately reflects any pet chosen in the local avatar dock (`localStorage`).
   * 2. Fetches `GET /api/roadmap/students/me/pet` to confirm or load global pet state.
   */
  load(): void {
    const local = readLocalStudentPet();
    if (local !== undefined) {
      this._mascot.set(local);
    }

    if (!this.http || typeof this.http.get !== 'function' || !this.isStudent()) {
      if (local === undefined) this._mascot.set(null);
      return;
    }

    // Asked once per user: every help on the page calls `load()`, and the locally saved pet
    // (read above) already reflects a change made in the dock without asking the server again.
    const key = this.currentUserKey();
    if (this.inFlight || this.loadedKey === key) {
      return;
    }

    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    const request = this.http.get<ApiResponse<StudentPetDto>>(STUDENT_PET_ENDPOINT, { context });
    // A test double of the HTTP service may answer nothing: then there is simply no mascot.
    if (!isObservable(request)) {
      this.loadedKey = key;
      return;
    }
    this.inFlight = true;
    request.subscribe({
      next: response => {
        this.inFlight = false;
        if (this.currentUserKey() !== key || !this.isStudent()) {
          this._mascot.set(null);
          return;
        }
        this.loadedKey = key;
        const serverPet = normalizeStudentPet(response?.data);
        if (readLocalStudentPet() === undefined || serverPet !== null) {
          this._mascot.set(serverPet);
        }
      },
      error: () => {
        this.inFlight = false;
        // Not retried on every help of the page: the next session (or user) asks again.
        this.loadedKey = key;
        if (readLocalStudentPet() === undefined) {
          this._mascot.set(null);
        }
      },
    });
  }

  private isStudent(): boolean {
    const roles = readSignal(this.tokenStore?.roles);
    if (Array.isArray(roles) && roles.includes('STUDENT')) return true;
    const authRole = readSignal(this.auth?.roles);
    return typeof authRole === 'string' && authRole.toLowerCase() === 'student';
  }

  private currentUserKey(): string {
    const tokenUserId = readSignal(this.tokenStore?.userId);
    if (typeof tokenUserId === 'string') return tokenUserId;
    const user = readSignal(this.auth?.currentUser) as { id?: unknown } | null | undefined;
    return typeof user?.id === 'string' ? user.id : 'student';
  }
}

/**
 * Reads a signal of a session service, or `undefined` when it is not there.
 *
 * Every screen with a help asks for the mascot as soon as it is shown, and the specs of many
 * screens replace the session services with partial doubles (no `roles`, no `userId`). The mascot
 * is decorative: it must never break a screen, so a missing signal just means no mascot.
 */
function readSignal(source: unknown): unknown {
  return typeof source === 'function' ? (source as () => unknown)() : undefined;
}
