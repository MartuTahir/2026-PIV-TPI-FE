import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceReplayComponent } from './evidence-replay.component';

describe('EvidenceReplayComponent', () => {
  let fixture: ComponentFixture<EvidenceReplayComponent>;
  let http: HttpTestingController;
  const base = '/api/practical-challenge/assessment/attempts/a1/evidence/replay';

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
    fixture = TestBed.createComponent(EvidenceReplayComponent);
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

  const step = (eventId: string, at: string, extra: Record<string, unknown> = {}): unknown => ({
    eventId,
    at,
    op: 'MODIFY',
    linesAdded: 1,
    linesRemoved: 0,
    content: `content of ${eventId}`,
    partial: false,
    erased: false,
    ...extra,
  });

  const firstPage = async (nextCursor: string | null = null): Promise<HTMLElement> => {
    fixture.detectChanges();
    TestBed.tick();
    const request = http.expectOne(req => req.url === base);
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush({
      attemptId: 'a1',
      totalSteps: 3,
      nextCursor,
      files: [
        {
          path: 'A.java',
          steps: [
            step('e1', '2026-10-30T10:00:00Z'),
            step('e2', '2026-10-30T10:01:00Z', { partial: true }),
          ],
        },
      ],
    });
    await settle();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows the whole file after the first step and says what the replay is', async () => {
    const root = await firstPage();
    expect(root.textContent).toContain('Cada paso muestra el archivo completo');
    expect(root.querySelector('generic-code-block')).not.toBeNull();
    expect(root.textContent).toContain('Paso 1 de 2 cargados (3 en total)');
  });

  it('marks a partial step in words and explains the file is incomplete', async () => {
    const root = await firstPage();
    fixture.componentInstance.select(1);
    await settle();
    expect(root.textContent).toContain('Parcial');
    expect(root.textContent).toContain('el archivo que ves está incompleto');
  });

  it('keeps the selection inside the loaded steps', async () => {
    await firstPage();
    fixture.componentInstance.select(99);
    expect(fixture.componentInstance.selected()).toBe(1);
    fixture.componentInstance.select(-4);
    expect(fixture.componentInstance.selected()).toBe(0);
  });

  it('loads the next page with the cursor the backend gave', async () => {
    await firstPage('2');
    expect(fixture.componentInstance.hasMore()).toBe(true);
    fixture.componentInstance.loadMore();
    const request = http.expectOne(req => req.url === base);
    expect(request.request.params.get('cursor')).toBe('2');
    request.flush({
      attemptId: 'a1',
      totalSteps: 3,
      nextCursor: null,
      files: [{ path: 'B.java', steps: [step('e3', '2026-10-30T10:02:00Z')] }],
    });
    await settle();
    expect(fixture.componentInstance.entries().map(entry => entry.eventId)).toEqual([
      'e1',
      'e2',
      'e3',
    ]);
    expect(fixture.componentInstance.hasMore()).toBe(false);
  });

  it('says an erased step was erased instead of showing a file', async () => {
    fixture.detectChanges();
    TestBed.tick();
    http
      .expectOne(req => req.url === base)
      .flush({
        attemptId: 'a1',
        totalSteps: 1,
        nextCursor: null,
        files: [
          {
            path: '',
            steps: [
              step('e1', '2026-10-30T10:00:00Z', { erased: true, content: null, partial: true }),
            ],
          },
        ],
      });
    await settle();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('El contenido de este paso fue borrado.');
    expect(root.querySelector('generic-code-block')).toBeNull();
  });

  it('says there are no changes when the attempt recorded none', async () => {
    fixture.detectChanges();
    TestBed.tick();
    http
      .expectOne(req => req.url === base)
      .flush({
        attemptId: 'a1',
        totalSteps: 0,
        nextCursor: null,
        files: [],
      });
    await settle();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No hay cambios registrados',
    );
  });

  it('offers a retry when the first page fails', async () => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(req => req.url === base).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(fixture.componentInstance.failed()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No se pudo cargar esta información',
    );
    fixture.componentInstance.loadMore();
    http
      .expectOne(req => req.url === base)
      .flush({
        attemptId: 'a1',
        totalSteps: 0,
        nextCursor: null,
        files: [],
      });
  });
});
