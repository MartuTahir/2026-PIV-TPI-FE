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

  it('reads the avatar endpoint and skips the error toast', () => {
    const { service, http } = setup();

    service.getMyPet();

    const request = http.request?.();
    expect(request).toMatchObject({ url: '/roadmap/students/me/avatar' });
    expect(typeof request === 'object' ? request.context?.get(SKIP_ERROR_TOAST) : undefined).toBe(
      true,
    );
  });

  it('maps the avatar pet and the chicken or robot variant', () => {
    const { service, http } = setup();

    service.getMyPet();

    expect(http.parse?.({ data: { avatar: { pet: 'chicken', chickenVariant: 'B' } } })).toEqual({
      kind: 'CHICKEN',
      color: 'B',
    });
    expect(http.parse?.({ data: { avatar: { pet: 'chicken' } } })).toEqual({
      kind: 'CHICKEN',
      color: 'A',
    });
    expect(http.parse?.({ data: { avatar: { pet: 'chicken', chickenVariant: 'A' } } })).toEqual({
      kind: 'CHICKEN',
      color: 'A',
    });
    expect(http.parse?.({ data: { avatar: { pet: 'robot', robotVariant: 'B' } } })).toEqual({
      kind: 'ROBOT',
      color: 'B',
    });
    expect(http.parse?.({ data: { avatar: { pet: 'robot_v2' } } })).toEqual({ kind: 'ROBOT_V2' });
    expect(http.parse?.({ data: { avatar: { pet: 'demon_walk' } } })).toEqual({
      kind: 'DEMON_WALK',
    });
  });

  it('falls back to the drone when the avatar has no pet', () => {
    const { service, http } = setup();

    service.getMyPet();

    expect(http.parse?.({ data: { avatar: { pet: 'none' } } })).toEqual(DEFAULT_PET);
    expect(http.parse?.({ data: { avatar: null } })).toEqual(DEFAULT_PET);
    expect(http.parse?.({ data: { avatar: { pet: 'unknown' } } })).toEqual(DEFAULT_PET);
    expect(http.parse?.(null)).toEqual(DEFAULT_PET);
    expect(http.parse?.({ data: null })).toEqual(DEFAULT_PET);
  });
});
