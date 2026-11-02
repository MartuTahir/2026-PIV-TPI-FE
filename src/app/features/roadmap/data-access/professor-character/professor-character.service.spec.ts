import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { ProfessorCharacterService } from './professor-character.service';
import type { AvatarModularConfig } from '../../../harbor/data-access/avatar-config';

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
});
