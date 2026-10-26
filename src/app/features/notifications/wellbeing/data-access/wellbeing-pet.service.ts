import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import {
  DEFAULT_PET,
  PET_KINDS,
  type PetKind,
  type StudentPet,
} from '../../../challenges/theoretical-challenges/data-access/student-pet';

/** The avatar Harbor already reads. Wellbeing takes the pet from it and draws nothing in 3D. */
const WELLBEING_AVATAR_ENDPOINT = '/roadmap/students/me/avatar';

/**
 * The student's pet, read from the avatar they already saved.
 * A missing, unknown or failed pet falls back to the drone and never blocks the screen.
 */
@Injectable({ providedIn: 'root' })
export class WellbeingPetService {
  private readonly http = inject(HttpGenericService);

  getMyPet(): HttpResourceRef<StudentPet | undefined> {
    return this.http.resource<StudentPet>(
      () => ({
        url: WELLBEING_AVATAR_ENDPOINT,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      }),
      { parse: petFromAvatar },
    );
  }
}

/** `data.avatar` of `GET /roadmap/students/me/avatar`, only the fields the pet uses. */
function petFromAvatar(raw: unknown): StudentPet {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_PET;
  const data = (raw as Record<string, unknown>)['data'];
  if (typeof data !== 'object' || data === null) return DEFAULT_PET;
  const avatar = (data as Record<string, unknown>)['avatar'];
  if (typeof avatar !== 'object' || avatar === null) return DEFAULT_PET;

  const record = avatar as Record<string, unknown>;
  const sent = typeof record['pet'] === 'string' ? record['pet'].trim().toUpperCase() : '';
  if (!sent || sent === 'NONE') return DEFAULT_PET;
  const kind = PET_KINDS.find((candidate): candidate is PetKind => candidate === sent);
  if (!kind) return DEFAULT_PET;
  if (kind === 'CHICKEN') {
    return { kind, color: record['chickenVariant'] === 'B' ? 'B' : 'A' };
  }
  if (kind === 'ROBOT') {
    return { kind, color: record['robotVariant'] === 'B' ? 'B' : 'A' };
  }
  return { kind };
}
