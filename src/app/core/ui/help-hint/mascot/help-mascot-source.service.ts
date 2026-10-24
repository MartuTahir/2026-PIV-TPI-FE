import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { isObservable } from 'rxjs';

import { HttpGenericService } from '../../../http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../interceptors/auth.interceptor';
import { ApiResponse } from '../../../models/api-response.model';
import { TokenStoreService } from '../../../services/token-store.service';
import type { HelpMascot, HelpMascotSource } from '../help-hint.models';
import { PetVariant, petSpec } from './help-mascot.catalog';

/** Endpoint confirmed by Roadmap for the student's normalized global pet. */
export const STUDENT_PET_ENDPOINT = '/roadmap/students/me/pet';

/**
 * `localStorage` key where the Harbor dock keeps the equipped avatar (and its pet). It is the same
 * key as `MODULAR_CONFIG_KEY` of `features/harbor/data-access/avatar-config`: it is repeated here
 * because `core` does not import from a feature, and a spec fails as soon as the two differ.
 */
export const LOCAL_PET_STORAGE_KEY = 'modular_character_config';

/** Payload returned inside `ApiResponse.data` by `GET /api/roadmap/students/me/pet`. */
export interface StudentPetDto {
  readonly pet: string | null;
  readonly color: string | null;
}

/** How the saucer was first called: it is Roadmap's `OVNI`. */
const PET_ALIASES: Readonly<Record<string, string>> = { ufo: 'ovni' };

/**
 * Normalizes the raw `{ pet, color }` payload from `GET /api/roadmap/students/me/pet` against the
 * closed 20-pet catalog.
 *
 * - `pet` arrives in uppercase (e.g. `'FOX'`, `'CHICKEN'`, `'ROBOT_V2'`); the old `'UFO'` is `'OVNI'`,
 *   like in the challenges, so a student has the same pet in both places.
 * - `color` (`'A' | 'B' | null`) only applies to `'CHICKEN'` and `'ROBOT'`.
 * - Any `null`, `'NONE'`, empty, or legacy value (`'DOG'`, `'FROG'`, `'DRAGONFLY'`, `'SALAMANDER'`)
 *   falls back to `null` ("no mascot").
 */
export function normalizeStudentPet(dto: StudentPetDto | null | undefined): HelpMascot | null {
  const sent = dto?.pet?.trim().toLowerCase();
  if (!sent || sent === 'none') return null;
  const rawPet = PET_ALIASES[sent] ?? sent;

  const rawColor = dto?.color?.trim().toUpperCase();
  const variant: PetVariant | undefined =
    rawColor === 'B' ? 'B' : rawColor === 'A' ? 'A' : undefined;

  const spec = petSpec(rawPet, variant);
  if (!spec) return null;

  return spec.variant ? { kind: rawPet, variant: spec.variant } : { kind: rawPet };
}

/** What the dock left in storage: the raw text (to notice a change) and the pet it names. */
interface LocalPet {
  readonly signature: string;
  /** `undefined` when nothing is stored, `null` when the stored pet is "none" or unknown. */
  readonly pet: HelpMascot | null | undefined;
}

/** Pets the dock no longer offers: they read as "none", like in the Harbor config. */
const LEGACY_PETS: readonly string[] = ['frog', 'dragonfly', 'salamander', 'dog', 'bull'];

/** True for a saved variant that reads `B`: any other value (or none) is the first variant. */
function isVariantB(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toUpperCase() === 'B';
}

function readLocalPet(): LocalPet {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LOCAL_PET_STORAGE_KEY);
  } catch {
    // Storage blocked: it reads as absent.
  }
  if (!raw) return { signature: '', pet: undefined };

  let config: { pet?: unknown; chickenVariant?: unknown; robotVariant?: unknown } | null;
  try {
    config = JSON.parse(raw) as typeof config;
  } catch {
    // Corrupt storage reads as absent.
    return { signature: '', pet: undefined };
  }
  if (!config || typeof config !== 'object') return { signature: '', pet: undefined };

  // The same reading as the Harbor config: no pet saved is its default drone, and an old pet is none.
  const saved = typeof config.pet === 'string' ? config.pet.trim().toLowerCase() : '';
  const rawPet = LEGACY_PETS.includes(saved) ? 'none' : saved || 'drone';
  if (rawPet === 'none') return { signature: raw, pet: null };

  let variant: PetVariant | undefined;
  if (rawPet === 'chicken') {
    variant = isVariantB(config.chickenVariant) ? 'B' : 'A';
  } else if (rawPet === 'robot') {
    variant = isVariantB(config.robotVariant) ? 'B' : 'A';
  }

  const spec = petSpec(rawPet, variant);
  if (!spec) return { signature: raw, pet: null };
  return {
    signature: raw,
    pet: spec.variant ? { kind: rawPet, variant: spec.variant } : { kind: rawPet },
  };
}

/**
 * Reads the pet equipped in the local avatar configuration (`localStorage`), if present.
 * - Returns `undefined` if no local configuration is stored.
 * - Returns `null` if the config has no pet, has `'none'`, or points to an unknown pet.
 * - Returns `{ kind, variant? }` if the pet belongs to the 20-pet catalog.
 */
export function readLocalStudentPet(): HelpMascot | null | undefined {
  return readLocalPet().pet;
}

/**
 * Gives the help the pet of the authenticated student, from `GET /api/roadmap/students/me/pet`.
 *
 * - Only a student has a mascot: a professor or an admin never gets one, whatever a student left
 *   saved in the same browser.
 * - Roadmap answers once per user, as soon as the first help of the page is drawn, and its answer is
 *   the truth: also when it says "no pet", the pet another student left in `localStorage` is not shown.
 * - The pet saved by the Harbor dock only counts when it changes after that answer (the student
 *   picked another one in the dock), or when Roadmap cannot be reached.
 *
 * Guards root service injections behind optional `HttpClient` so unit tests that render
 * `<app-help-hint>` without HTTP or auth providers work with zero extra setup. The session is read
 * from `TokenStoreService` only: `AuthService` is not created here, so a screen whose spec never
 * builds it (or replaces the token store with a partial double) is not affected by the help.
 */
@Injectable({ providedIn: 'root' })
export class HelpMascotSourceService implements HelpMascotSource {
  private readonly httpClient = inject(HttpClient, { optional: true });
  private readonly http = this.httpClient ? inject(HttpGenericService, { optional: true }) : null;
  private readonly tokenStore = this.httpClient
    ? inject(TokenStoreService, { optional: true })
    : null;

  private readonly _mascot = signal<HelpMascot | null>(null);
  readonly mascot = this._mascot.asReadonly();

  /** The user Roadmap has answered for (or failed to), so it is asked once. */
  private loadedKey: string | null = null;
  private inFlight = false;
  /** What the dock had saved the last time the help looked, to notice that it changed. */
  private seenLocal = '';

  constructor() {
    effect(() => {
      const userId = this.currentUserKey();
      if (this.loadedKey !== null && this.loadedKey !== userId) {
        this.loadedKey = null;
        this.inFlight = false;
        this.seenLocal = '';
        this._mascot.set(null);
      }
    });
  }

  /**
   * Prepares the student's pet:
   * 1. Asks `GET /api/roadmap/students/me/pet` once per user and takes its answer as the pet.
   * 2. Afterwards, follows a pet the student picks in the Harbor dock (`localStorage`).
   */
  load(): void {
    if (!this.isStudent()) {
      this._mascot.set(null);
      return;
    }
    const local = readLocalPet();

    if (!this.http || typeof this.http.get !== 'function') {
      // Nobody to ask: the pet of the dock is all there is.
      this._mascot.set(local.pet ?? null);
      return;
    }

    const key = this.currentUserKey();
    if (this.loadedKey === key) {
      if (local.signature !== this.seenLocal) {
        this.seenLocal = local.signature;
        if (local.pet !== undefined) this._mascot.set(local.pet);
      }
      return;
    }
    if (this.inFlight) return;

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
        this.seenLocal = readLocalPet().signature;
        // Roadmap's answer is the truth, also when it says the student has no pet.
        this._mascot.set(normalizeStudentPet(response?.data));
      },
      error: () => {
        this.inFlight = false;
        // Not retried on every help of the page: the next session (or user) asks again. Meanwhile
        // the pet of the dock is the best there is.
        this.loadedKey = key;
        const saved = readLocalPet();
        this.seenLocal = saved.signature;
        this._mascot.set(saved.pet ?? null);
      },
    });
  }

  private isStudent(): boolean {
    const roles = readSignal(this.tokenStore?.roles);
    return Array.isArray(roles) && roles.includes('STUDENT');
  }

  private currentUserKey(): string {
    const tokenUserId = readSignal(this.tokenStore?.userId);
    return typeof tokenUserId === 'string' ? tokenUserId : 'student';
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
