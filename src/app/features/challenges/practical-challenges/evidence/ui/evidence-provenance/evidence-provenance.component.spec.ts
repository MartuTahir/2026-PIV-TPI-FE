import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceProvenanceComponent } from './evidence-provenance.component';

describe('EvidenceProvenanceComponent', () => {
  let fixture: ComponentFixture<EvidenceProvenanceComponent>;
  let http: HttpTestingController;
  const url = '/api/practical-challenge/assessment/attempts/a1/evidence/provenance';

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
    fixture = TestBed.createComponent(EvidenceProvenanceComponent);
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

  it('labels the figures as an estimate by timing, not as who wrote the code', async () => {
    const root = await answer({
      attemptId: 'a1',
      estimated: true,
      typedChars: 500,
      pastedChars: 300,
      aiSimilarChars: 100,
      unexplainedChars: 100,
      totalChars: 1000,
    });
    expect(root.querySelector('app-evidence-info-hint button')).not.toBeNull();
    expect(fixture.componentInstance.hint()).toContain('Estimación');
    expect(fixture.componentInstance.hint()).toContain('no quién lo escribió');
  });

  it('shows the five origins with their numbers and their explanation, never by color alone', async () => {
    const root = await answer({
      attemptId: 'a1',
      estimated: true,
      typedChars: 500,
      pastedChars: 300,
      aiSimilarChars: 100,
      unexplainedChars: 100,
      totalChars: 1000,
    });
    expect(root.querySelectorAll('tbody tr').length).toBe(5);
    expect(root.textContent).toContain('Aplicado por el agente');
    expect(root.textContent).toContain('Tipeado');
    expect(root.textContent).toContain('Pegado desde afuera');
    expect(root.textContent).toContain('Pegado parecido al tutor');
    expect(root.textContent).toContain('Sin explicación');
    expect(root.textContent).toContain('500');
    expect(root.textContent).toContain('50 %');
    expect(root.textContent).toContain('Texto que apareció como escritura');
  });

  it('shows the code an agent applied without raising the outside-the-editor notice', async () => {
    const root = await answer({
      attemptId: 'a1',
      estimated: true,
      typedChars: 36,
      pastedChars: 0,
      aiSimilarChars: 0,
      unexplainedChars: 0,
      agentAppliedChars: 64,
      totalChars: 100,
    });
    expect(root.textContent).toContain('64 %');
    expect(fixture.componentInstance.outside()).toBe(0);
    expect(fixture.componentInstance.level()).toBeNull();
  });

  it('says there is nothing to attribute when no code was edited', async () => {
    const root = await answer({
      attemptId: 'a1',
      estimated: true,
      typedChars: 0,
      pastedChars: 0,
      aiSimilarChars: 0,
      unexplainedChars: 0,
      totalChars: 0,
    });
    expect(root.querySelectorAll('tbody tr').length).toBe(0);
    expect(root.textContent).toContain('No hay cambios para atribuir');
  });

  it('warns when the backend did not mark the figure as an estimate', async () => {
    const root = await answer({
      attemptId: 'a1',
      estimated: false,
      typedChars: 10,
      pastedChars: 0,
      aiSimilarChars: 0,
      unexplainedChars: 0,
      totalChars: 10,
    });
    expect(root.querySelector('generic-callout')?.textContent).toContain('no marcó esta cifra');
  });

  it('stays quiet while most of the code appeared typed, and warns from half of it', async () => {
    const root = await answer({
      attemptId: 'a1',
      estimated: true,
      typedChars: 900,
      pastedChars: 100,
      aiSimilarChars: 0,
      unexplainedChars: 0,
      totalChars: 1000,
    });
    expect(fixture.componentInstance.level()).toBeNull();
    expect(root.querySelector('generic-callout')).toBeNull();
  });

  it('warns when half of the code did not appear typed', async () => {
    await answer({
      attemptId: 'a1',
      estimated: true,
      typedChars: 500,
      pastedChars: 500,
      aiSimilarChars: 0,
      unexplainedChars: 0,
      totalChars: 1000,
    });
    expect(fixture.componentInstance.level()).toBe('warning');
  });

  it('turns the notice into a danger when almost nothing appeared typed', async () => {
    const root = await answer({
      attemptId: 'a1',
      estimated: true,
      typedChars: 34,
      pastedChars: 56836,
      aiSimilarChars: 0,
      unexplainedChars: 0,
      totalChars: 56870,
    });
    expect(fixture.componentInstance.level()).toBe('danger');
    expect(root.querySelector('generic-callout')?.textContent).toContain('100 %');
    const rowTone = fixture.componentInstance.rowTone;
    expect(rowTone({ id: 'pasted', share: 100 })).toBe('danger');
    expect(rowTone({ id: 'pasted', share: 60 })).toBe('gold');
    expect(rowTone({ id: 'pasted', share: 20 })).toBeNull();
    expect(rowTone({ id: 'typed', share: 100 })).toBeNull();
  });
});
