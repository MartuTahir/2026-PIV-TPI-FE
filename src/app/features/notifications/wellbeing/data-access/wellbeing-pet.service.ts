import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import {
  GLOBAL_PET_ENDPOINT,
  petFromResponse,
  type StudentPet,
  type StudentPetResponse,
} from '../../../challenges/theoretical-challenges/data-access/student-pet';

function petResponseOf(value: unknown): StudentPetResponse | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const body = value as Record<string, unknown>;
  const data = body['data'];
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const record = data as Record<string, unknown>;
  return {
    pet: typeof record['pet'] === 'string' ? record['pet'] : null,
    color: typeof record['color'] === 'string' ? record['color'] : null,
  };
}

/**
 * Reads the student's pet from Roadmap. The response is optional decoration: a missing,
 * unknown or failed pet falls back to Roadmap's default drone and never blocks the screen.
 */
@Injectable({ providedIn: 'root' })
export class WellbeingPetService {
  private readonly http = inject(HttpGenericService);

  getMyPet(): HttpResourceRef<StudentPet | undefined> {
    return this.http.resource<StudentPet>(
      () => ({
        url: GLOBAL_PET_ENDPOINT,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      }),
      { parse: raw => petFromResponse(petResponseOf(raw)) },
    );
  }
}
