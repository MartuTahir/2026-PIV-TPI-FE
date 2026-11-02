// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { ProfessorCharacterService } from './professor-character.service';
import type { AvatarModularConfig } from '../../../harbor/data-access/avatar-config';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // already initialized
}

describe('ProfessorCharacterService', () => {
  let service: ProfessorCharacterService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ProfessorCharacterService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProfessorCharacterService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    TestBed.resetTestingModule();
  });

  it('loads my professor character and adapts snake_case fields', async () => {
    const promise = firstValueFrom(service.getMyCharacter());

    const req = httpTesting.expectOne('/api/roadmap/professors/me/character');
    expect(req.request.method).toBe('GET');
    req.flush({
      data: {
        professor_id: 'prof-1',
        professor_name: 'Juan Pérez',
        avatar: null,
        dialogues: ['Hola'],
      },
    });

    const char = await promise;
    expect(char.professorId).toBe('prof-1');
    expect(char.professorName).toBe('Juan Pérez');
    expect(char.dialogues).toEqual(['Hola']);
  });

  it('saves my professor character', async () => {
    const avatar = { characterClass: 'Knight' } as AvatarModularConfig;
    const dialogues = ['Hola', 'Bienvenidos'];

    const promise = firstValueFrom(service.saveMyCharacter(avatar, dialogues));

    const req = httpTesting.expectOne('/api/roadmap/professors/me/character');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ avatar, dialogues });
    req.flush({
      data: {
        professor_id: 'prof-1',
        professor_name: 'Juan Pérez',
        avatar,
        dialogues,
      },
    });

    const char = await promise;
    expect(char.professorId).toBe('prof-1');
    expect(char.dialogues).toEqual(dialogues);
  });

  it('fetches assigned professors for a course', async () => {
    const promise = firstValueFrom(service.getCourseProfessors('course-123'));

    const req = httpTesting.expectOne('/api/roadmap/courses/course-123/professors/characters');
    expect(req.request.method).toBe('GET');
    req.flush({
      data: [
        {
          professor_id: 'prof-2',
          professor_name: 'Marta',
          avatar: null,
          dialogues: ['Hola, soy Marta'],
        },
      ],
    });

    const profs = await promise;
    expect(profs.length).toBe(1);
    expect(profs[0].professorName).toBe('Marta');
  });

  it('falls back to local storage character when backend returns 404', async () => {
    localStorage.setItem(
      'tpi.professor_character.me',
      JSON.stringify({
        professorId: 'prof-fallback',
        professorName: 'Fallback Teacher',
        avatar: null,
        dialogues: ['Diálogo local'],
      }),
    );

    const promise = firstValueFrom(service.getCourseProfessors('course-404'));
    const req = httpTesting.expectOne('/api/roadmap/courses/course-404/professors/characters');
    req.flush('Not Found', { status: 404, statusText: 'Not Found' });

    const profs = await promise;
    expect(profs.length).toBe(1);
    expect(profs[0].professorId).toBe('prof-fallback');
    expect(profs[0].dialogues).toEqual(['Diálogo local']);

    localStorage.removeItem('tpi.professor_character.me');
  });

  it('replaces student names in local fallback with teacher default', async () => {
    localStorage.setItem(
      'tpi.professor_character.me',
      JSON.stringify({
        professorId: 'prof-fallback',
        professorName: 'Alumno2 Tpi',
        avatar: null,
        dialogues: ['Hola, soy Alumno2 Tpi'],
      }),
    );

    const promise = firstValueFrom(service.getCourseProfessors('course-404'));
    const req = httpTesting.expectOne('/api/roadmap/courses/course-404/professors/characters');
    req.flush('Not Found', { status: 404, statusText: 'Not Found' });

    const profs = await promise;
    expect(profs[0].professorName).toBe('Hernán');
    expect(profs[0].dialogues[0]).toBe('Hola, soy Hernán');

    localStorage.removeItem('tpi.professor_character.me');
  });

  it('handles 404 with empty localStorage and provides default fallback character', async () => {
    localStorage.removeItem('tpi.professor_character.me');

    const promise = firstValueFrom(service.getCourseProfessors('course-404-empty'));
    const req = httpTesting.expectOne(
      '/api/roadmap/courses/course-404-empty/professors/characters',
    );
    req.flush('Not Found', { status: 404, statusText: 'Not Found' });

    const profs = await promise;
    expect(profs.length).toBe(1);
    expect(profs[0].professorName).toBe('Hernán');
    expect(profs[0].avatar).toBeDefined();
    expect(profs[0].dialogues[0]).toBe('Hola, soy Hernán');
  });

  it('handles corrupted JSON in localStorage gracefully without throwing', async () => {
    localStorage.setItem('tpi.professor_character.me', '{not-valid-json');

    const promise = firstValueFrom(service.getCourseProfessors('course-corrupted'));
    const req = httpTesting.expectOne(
      '/api/roadmap/courses/course-corrupted/professors/characters',
    );
    req.flush('Not Found', { status: 404, statusText: 'Not Found' });

    const profs = await promise;
    expect(profs.length).toBe(1);
    expect(profs[0].professorName).toBe('Hernán');
    expect(profs[0].dialogues[0]).toBe('Hola, soy Hernán');

    localStorage.removeItem('tpi.professor_character.me');
  });

  it('adapts multiple professors returned from endpoint', async () => {
    const promise = firstValueFrom(service.getCourseProfessors('course-multi'));

    const req = httpTesting.expectOne('/api/roadmap/courses/course-multi/professors/characters');
    req.flush({
      data: [
        {
          professor_id: 'p1',
          professor_name: 'Prof. Ana',
          avatar: null,
          dialogues: ['Diálogo 1'],
        },
        {
          professor_id: 'p2',
          professor_name: 'Prof. Carlos',
          avatar: null,
          dialogues: ['Diálogo 2'],
        },
      ],
    });

    const profs = await promise;
    expect(profs.length).toBe(2);
    expect(profs[0].professorName).toBe('Prof. Ana');
    expect(profs[1].professorName).toBe('Prof. Carlos');
  });
});
