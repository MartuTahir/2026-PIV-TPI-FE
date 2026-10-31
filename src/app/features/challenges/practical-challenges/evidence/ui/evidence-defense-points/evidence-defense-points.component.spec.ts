import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceDefensePointsComponent } from './evidence-defense-points.component';

describe('EvidenceDefensePointsComponent', () => {
  let fixture: ComponentFixture<EvidenceDefensePointsComponent>;
  let http: HttpTestingController;
  const url = '/api/practical-challenge/assessment/attempts/a1/evidence/defense-points';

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
    fixture = TestBed.createComponent(EvidenceDefensePointsComponent);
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

  it('says the points are reasons to ask, not accusations', async () => {
    const root = await answer({ attemptId: 'a1', points: [] });
    expect(root.querySelector('[role="note"]')?.textContent).toContain('no acusaciones');
    expect(root.textContent).toContain('No hay puntos para sugerir');
  });

  it('shows each point with its reason, file, fragment and a jump to the cited event', async () => {
    const root = await answer({
      attemptId: 'a1',
      points: [
        {
          reasonCode: 'SUDDEN_COMPLETION',
          file: 'Main.java',
          fragment: 'int total = 0;',
          chars: 900,
          eventIds: [
            '11111111-1111-4111-8111-111111111111',
            '22222222-2222-4222-8222-222222222222',
          ],
        },
        { reasonCode: 'LARGE_INSERTION', file: null, fragment: null, chars: 500, eventIds: [] },
      ],
    });
    expect(root.textContent).toContain('900 caracteres');
    expect(root.textContent).toContain('Archivo: Main.java');
    expect(root.querySelectorAll('generic-code-block').length).toBe(1);
    expect(root.textContent).toContain('no quedó registrado');
    expect(root.querySelectorAll('li generic-button').length).toBe(1);
  });

  it('cites the last event of a point, which is the stretch it is about', async () => {
    const cited: string[] = [];
    fixture.componentInstance.eventSelected.subscribe(id => cited.push(id));
    const root = await answer({
      attemptId: 'a1',
      points: [
        {
          reasonCode: 'PASTE_BURST_VS_AI',
          file: 'Main.java',
          fragment: 'x',
          chars: 900,
          eventIds: [
            '11111111-1111-4111-8111-111111111111',
            '22222222-2222-4222-8222-222222222222',
          ],
        },
      ],
    });
    (root.querySelector('li generic-button button') as HTMLButtonElement).click();
    expect(cited).toEqual(['22222222-2222-4222-8222-222222222222']);
  });

  it('offers a retry when the read fails', async () => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(url).flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No se pudo cargar esta información',
    );
  });
});
