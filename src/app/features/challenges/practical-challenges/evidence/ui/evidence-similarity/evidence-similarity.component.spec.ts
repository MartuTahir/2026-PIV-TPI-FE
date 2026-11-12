import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceSimilarityComponent } from './evidence-similarity.component';

describe('EvidenceSimilarityComponent', () => {
  let fixture: ComponentFixture<EvidenceSimilarityComponent>;
  let http: HttpTestingController;
  const url = '/api/practical-challenge/assessment/attempts/a1/similarity';

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      TestBed.tick();
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvidenceSimilarityComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('attemptId', 'a1');
  });
  afterEach(() => {
    try {
      http.verify({ ignoreCancelled: true });
    } finally {
      fixture.destroy();
      TestBed.resetTestingModule();
    }
  });

  const answer = async (body: object): Promise<HTMLElement> => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(url).flush(body);
    await settle();
    return fixture.nativeElement as HTMLElement;
  };

  it('always says it is a comparison to read and not an alert', async () => {
    const root = await answer({
      attemptId: 'a1',
      status: 'DONE',
      algorithmVersion: 'winnow-v1',
      pairs: [],
    });
    expect(root.querySelector('[role="note"]')?.textContent).toContain('no una alerta');
  });

  it('shows each pair with its percentage and the shared fragments side by side', async () => {
    const root = await answer({
      attemptId: 'a1',
      status: 'DONE',
      algorithmVersion: 'winnow-v1',
      pairs: [
        {
          otherAttemptId: 'a2',
          otherStudentId: 'ana',
          score: 0.826,
          computedAt: '2026-10-30T12:00:00Z',
          fragments: [
            {
              fileA: 'A.java',
              startLineA: 1,
              endLineA: 4,
              fileB: 'B.java',
              startLineB: 10,
              endLineB: 13,
              snippetA: 'int a = 1;',
              snippetB: null,
            },
          ],
        },
      ],
    });
    expect(root.textContent).toContain('Otro alumno del curso');
    expect(root.textContent).not.toContain('ana');
    expect(root.textContent).toContain('83 % de similitud');
    expect(root.textContent).toContain('1 fragmentos coincidentes');
    expect(root.textContent).toContain('Este intento');
    expect(root.textContent).toContain('El otro intento');
    expect(root.textContent).toContain('El texto de este fragmento no está disponible.');
  });

  it('names the other student from the roster of the course, never by id', async () => {
    fixture.componentRef.setInput('cohortId', 'c1');
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(url).flush({
      attemptId: 'a1',
      status: 'DONE',
      algorithmVersion: 'winnow-v1',
      pairs: [
        {
          otherAttemptId: 'a2',
          otherStudentId: 'u-ana',
          score: 0.5,
          computedAt: '2026-10-30T12:00:00Z',
          fragments: [],
        },
      ],
    });
    http
      .expectOne(request => request.url.includes('/course-cohorts/c1/participants'))
      .flush({
        page: 0,
        totalPages: 1,
        content: [{ userId: 'u-ana', fullName: 'Ana Pérez' }],
      });
    await settle();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Ana Pérez');
    expect(text).not.toContain('u-ana');
  });

  it('explains what the comparison really looks at', async () => {
    const root = await answer({
      attemptId: 'a1',
      status: 'DONE',
      algorithmVersion: 'winnow-v1',
      pairs: [],
    });
    expect(root.textContent).toContain('Qué compara realmente');
    // winnow-v2 (33c7185084): only long stretches in the same order count, not the structure.
    expect(root.textContent).toContain(
      'Solo cuentan los tramos largos que coinciden en el mismo orden',
    );
    expect(root.textContent).not.toContain('coeficiente de Dice');
  });

  it("says an empty result does not prove the work is the student's own", async () => {
    const root = await answer({
      attemptId: 'a1',
      status: 'DONE',
      algorithmVersion: 'winnow-v1',
      pairs: [],
    });
    expect(root.textContent).toContain('No se encontraron entregas parecidas');
    expect(root.textContent).toContain('no prueba');
  });

  it('tells apart a comparison that never ran from one that found nothing', async () => {
    const root = await answer({
      attemptId: 'a1',
      status: 'NOT_REGISTERED',
      algorithmVersion: 'winnow-v1',
      pairs: [],
    });
    expect(root.textContent).toContain('Todavía no se comparó este intento');
    expect(root.textContent).not.toContain('No se encontraron entregas parecidas');
  });

  it('offers a retry when the read fails', async () => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(url).flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('No se pudo cargar esta información');
    expect(root.querySelector('generic-empty-state generic-button')).not.toBeNull();
  });
});
