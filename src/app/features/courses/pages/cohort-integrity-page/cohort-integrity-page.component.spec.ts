import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { CohortIntegrityPageComponent } from './cohort-integrity-page.component';

const endpoint = '/api/practical-challenge/courses/course-1/attempts/integrity';

const row = (
  attemptId: string,
  studentId: string | null,
  priorityCount: number,
  maxSimilarity: number | null,
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({
  attemptId,
  studentId,
  submitted: true,
  reviewSignalCount: priorityCount,
  integritySignalCount: 0,
  priorityCount,
  maxSimilarity,
  similarityStatus: 'DONE',
  origin: 'ENVIRONMENT',
  ...extra,
});

const board = (
  attempts: Record<string, unknown>[],
  nextCursor: string | null = null,
): Record<string, unknown> => ({
  courseId: 'course-1',
  challengeId: 'ch-1',
  generatedAt: '2026-10-30T12:00:00Z',
  nextCursor,
  attempts,
});

describe('CohortIntegrityPageComponent', () => {
  let fixture: ComponentFixture<CohortIntegrityPageComponent>;
  let http: HttpTestingController;
  const columns = signal<{ challengeId: string; title: string; contentType: string | null }[]>([]);

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      TestBed.tick();
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    fixture.detectChanges();
  };

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const choose = async (challengeId: string): Promise<void> => {
    fixture.componentRef.setInput('challengeId', challengeId);
    fixture.detectChanges();
    await settle();
  };

  beforeEach(async () => {
    columns.set([
      { challengeId: 'ch-1', title: 'Sums', contentType: 'PRACTICAL' },
      { challengeId: 'ch-2', title: 'Quiz', contentType: 'THEORETICAL' },
      { challengeId: 'ch-3', title: 'Lists', contentType: null },
    ]);
    await TestBed.configureTestingModule({
      imports: [CohortIntegrityPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'course-1' }) } },
        {
          provide: CohortGradesService,
          useValue: {
            gradebook: (): object => ({
              value: (): object => ({ columns: columns() }),
              isLoading: (): boolean => false,
            }),
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CohortIntegrityPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    try {
      http.verify({ ignoreCancelled: true });
    } finally {
      fixture.destroy();
      TestBed.resetTestingModule();
    }
  });

  it('offers the practical challenges and reads nothing until one is chosen', async () => {
    await settle();
    expect(fixture.componentInstance.options().map(option => option.value)).toEqual([
      'ch-1',
      'ch-3',
    ]);
    http.expectNone(request => request.url === endpoint);
  });

  it('says it orders what to open and is not a score or a verdict', async () => {
    await settle();
    const note = (fixture.nativeElement as HTMLElement).querySelector('[role="note"]');
    expect(note?.textContent).toContain('No es un puntaje ni un veredicto');
  });

  it('reads the board of the challenge and orders it by priority', async () => {
    await choose('ch-1');
    const request = http.expectOne(candidate => candidate.url === endpoint);
    expect(request.request.params.get('challenge_id')).toBe('ch-1');
    expect(request.request.params.get('limit')).toBe('100');
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush(
      board([
        row('a-1', 'zoe', 1, 0.2),
        row('a-2', 'ana', 3, null),
        row('a-3', 'bruno', 1, 0.9, { submitted: false, origin: 'LEGACY' }),
      ]),
    );
    await settle();
    const page = fixture.componentInstance;
    expect(page.rows().map(item => item.attemptId)).toEqual(['a-2', 'a-3', 'a-1']);
    expect(page.tableRows().map(item => item['student'])).toEqual(['ana', 'bruno', 'zoe']);
    const second = page.tableRows()[1];
    expect(second['similarity']).toBe(90);
    expect(second['origin']).toBe('Fuera del entorno');
    expect(second['status']).toBe('En curso');
    expect(page.tableRows()[0]['similarity']).toBeNull();
    expect(text()).toContain('3 intentos cargados');
  });

  it('loads the next page with the cursor and keeps the rows already shown', async () => {
    await choose('ch-1');
    http
      .expectOne(candidate => candidate.url === endpoint)
      .flush(board([row('a-1', 'zoe', 1, null)], 'a-1'));
    await settle();
    const page = fixture.componentInstance;
    expect(page.hasMore()).toBe(true);
    page.load();
    const next = http.expectOne(candidate => candidate.url === endpoint);
    expect(next.request.params.get('cursor')).toBe('a-1');
    next.flush(board([row('a-2', 'ana', 2, null)]));
    await settle();
    expect(page.rows().map(item => item.attemptId)).toEqual(['a-2', 'a-1']);
    expect(page.hasMore()).toBe(false);
  });

  it('offers a retry when the board cannot be read', async () => {
    await choose('ch-1');
    http
      .expectOne(candidate => candidate.url === endpoint)
      .flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    const page = fixture.componentInstance;
    expect(page.failed()).toBe(true);
    expect(text()).toContain('No se pudo cargar el tablero');
    page.load();
    http.expectOne(candidate => candidate.url === endpoint).flush(board([]));
    await settle();
    expect(page.failed()).toBe(false);
    expect(text()).toContain('No hay intentos para mostrar');
  });

  it('opens the evidence of the attempt keeping the course context for the way back', async () => {
    await choose('ch-1');
    http
      .expectOne(candidate => candidate.url === endpoint)
      .flush(board([row('a-2', 'ana', 3, null)]));
    await settle();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.open({ id: 'a-2' });
    expect(navigate).toHaveBeenCalledWith(['/attempts', 'a-2', 'evidence'], {
      queryParams: { cohortId: 'course-1', challengeId: 'ch-1', studentId: 'ana' },
    });
  });

  it('says the course has no practical challenge instead of an empty select', async () => {
    columns.set([{ challengeId: 'ch-2', title: 'Quiz', contentType: 'THEORETICAL' }]);
    fixture.detectChanges();
    await settle();
    expect(fixture.componentInstance.options().length).toBe(0);
    expect(text()).toContain('Este curso no tiene desafíos prácticos');
  });
});
