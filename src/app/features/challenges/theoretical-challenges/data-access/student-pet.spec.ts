import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { ApiResponse } from '../../../../core/models';

import {
  DEFAULT_PET,
  GLOBAL_PET_ENDPOINT,
  PET_KINDS,
  StudentPetResponse,
  StudentPetService,
  coursePetEndpoint,
  petFromResponse,
} from './student-pet';

describe('StudentPetService (HU74, contract with roadmap)', () => {
  const get = vi.fn();
  const service = (): StudentPetService => TestBed.inject(StudentPetService);

  /** What roadmap sends: the response wrapped in its envelope. */
  const envelope = (data: StudentPetResponse): ApiResponse<StudentPetResponse> => ({
    data,
    success: true,
    timestamp: '2026-10-17T22:00:00Z',
  });

  beforeEach(() => {
    get.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: { get } }],
    });
  });

  it('knows the twenty pets of roadmap, and not the ones they dropped', () => {
    expect(PET_KINDS.length).toBe(20);
    for (const dropped of ['MUMMY', 'CAT', 'FLYING_DEMON', 'FLYING_ALIEN', 'CACTUS_MAN']) {
      expect(PET_KINDS as readonly string[]).not.toContain(dropped);
    }
  });

  it('asks for the pet of the course the world answered with', () => {
    get.mockReturnValue(of(envelope({ pet: 'PENGUIN', color: null })));
    const pets = service();

    pets.load('co-1').subscribe();

    expect(get).toHaveBeenCalledWith(coursePetEndpoint('co-1'));
    expect(coursePetEndpoint('co-1')).toBe('/roadmap/courses/co-1/students/me/pet');
    expect(pets.pet()).toEqual({ kind: 'PENGUIN' });
  });

  it('asks for the most recent pet when the course is unknown', () => {
    get.mockReturnValue(of(envelope({ pet: 'FOX', color: null })));
    const pets = service();

    pets.load(null).subscribe();

    expect(get).toHaveBeenCalledWith(GLOBAL_PET_ENDPOINT);
    expect(pets.pet()).toEqual({ kind: 'FOX' });
  });

  it('plays the drone for a student who chose no pet, or when roadmap fails', () => {
    const pets = service();
    pets.use({ kind: 'FOX' });

    get.mockReturnValueOnce(of(envelope({ pet: null, color: null })));
    pets.load('co-1').subscribe();
    expect(pets.pet()).toEqual(DEFAULT_PET);

    pets.use({ kind: 'FOX' });
    get.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    pets.load('co-1').subscribe();
    expect(pets.pet()).toEqual(DEFAULT_PET);
  });

  describe('petFromResponse', () => {
    it('keeps only the variants A and B, and A when there is none, for the chicken and the robot', () => {
      expect(petFromResponse({ pet: 'CHICKEN', color: 'B' })).toEqual({
        kind: 'CHICKEN',
        color: 'B',
      });
      expect(petFromResponse({ pet: 'CHICKEN', color: null })).toEqual({
        kind: 'CHICKEN',
        color: 'A',
      });
      expect(petFromResponse({ pet: 'ROBOT', color: 'RED' })).toEqual({
        kind: 'ROBOT',
        color: 'A',
      });
    });

    it('drops the color of a pet without variants', () => {
      expect(petFromResponse({ pet: 'OWL', color: 'B' })).toEqual({ kind: 'OWL' });
    });

    it('knows every pet of the roadmap catalog, as roadmap sends it in capitals', () => {
      // The ids of the pet list of the 3D world (assets/roadmap/world-3d/Assets/Cosmetics/cosmetics.js).
      const roadmapIds = [
        'ovni',
        'drone',
        'owl',
        'bat',
        'ghost',
        'demon',
        'alpaking',
        'dragon',
        'chicken',
        'fox',
        'robot',
        'alien',
        'cactoro',
        'demon_walk',
        'ninja',
        'penguin',
        'robot_v2',
        'snowman',
        'yeti',
        'zombie',
      ];

      for (const id of roadmapIds) {
        expect(petFromResponse({ pet: id.toUpperCase(), color: null }).kind).toBe(id.toUpperCase());
      }
    });

    it('reads the saucer under its first name too', () => {
      expect(petFromResponse({ pet: 'UFO', color: null })).toEqual({ kind: 'OVNI' });
    });

    it('falls back to the drone on an id the front does not know', () => {
      expect(petFromResponse({ pet: 'MUMMY', color: null })).toEqual(DEFAULT_PET);
      expect(petFromResponse(null)).toEqual(DEFAULT_PET);
    });
  });
});
