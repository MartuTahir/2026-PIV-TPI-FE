import { HttpResourceOptions, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import {
  DEFAULT_PET,
  type StudentPet,
} from '../../../challenges/theoretical-challenges/data-access/student-pet';

import { WellbeingPetService } from './wellbeing-pet.service';

class HttpStub {
  request: (() => string | HttpResourceRequest | undefined) | null = null;
  parse: ((value: unknown) => StudentPet) | null = null;

  resource<T>(
    requestFn: () => string | HttpResourceRequest | undefined,
    options?: HttpResourceOptions<T, unknown>,
  ): HttpResourceRef<T | undefined> {
    this.request = requestFn;
    this.parse = (options?.parse as ((value: unknown) => StudentPet) | undefined) ?? null;
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('WellbeingPetService', () => {
  function setup(): { service: WellbeingPetService; http: HttpStub } {
    const http = new HttpStub();
    TestBed.configureTestingModule({
      providers: [WellbeingPetService, { provide: HttpGenericService, useValue: http }],
    });
    return { service: TestBed.inject(WellbeingPetService), http };
  }

  it('reads the global pet endpoint without a manual identity', () => {
    const { service, http } = setup();

    service.getMyPet();

    const request = http.request?.();
    expect(request).toMatchObject({ url: '/roadmap/students/me/pet' });
    expect(typeof request === 'object' ? request.context?.get(SKIP_ERROR_TOAST) : undefined).toBe(
      true,
    );
  });

  it('maps a pet and its variant', () => {
    const { service, http } = setup();

    service.getMyPet();

    expect(http.parse?.({ data: { pet: 'CHICKEN', color: 'B' } })).toEqual({
      kind: 'CHICKEN',
      color: 'B',
    });
    expect(http.parse?.({ data: { pet: 'OWL', color: 'B' } })).toEqual({ kind: 'OWL' });
    expect(http.parse?.({ data: { pet: 'UFO', color: null } })).toEqual({ kind: 'OVNI' });
  });

  it('falls back to the roadmap drone when there is no pet or it is unknown', () => {
    const { service, http } = setup();

    service.getMyPet();

    expect(http.parse?.({ data: { pet: null, color: null } })).toEqual(DEFAULT_PET);
    expect(http.parse?.({ data: { pet: 'UNKNOWN', color: null } })).toEqual(DEFAULT_PET);
    expect(http.parse?.(null)).toEqual(DEFAULT_PET);
  });
});
