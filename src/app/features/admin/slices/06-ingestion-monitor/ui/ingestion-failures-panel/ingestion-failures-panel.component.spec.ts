import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { IngestionFailureFilters } from '../../data-access/ingestion-monitor.model';
import { IngestionMonitorService, PagedQuery } from '../../data-access/ingestion-monitor.service';
import {
  failure,
  MonitorFakes,
  monitorFakes,
  page,
  sourceOverview,
} from '../../testing/ingestion-monitor.testing';
import { IngestionFailuresPanelComponent } from './ingestion-failures-panel.component';

const FROM = '2026-10-27T12:00:00.000Z';

describe('IngestionFailuresPanelComponent', () => {
  let fixture: ComponentFixture<IngestionFailuresPanelComponent>;
  let fakes: MonitorFakes;

  async function createFixture(): Promise<void> {
    fakes = monitorFakes();
    await TestBed.configureTestingModule({
      imports: [IngestionFailuresPanelComponent],
      providers: [
        { provide: IngestionMonitorService, useValue: fakes.service },
        provideSpanishI18n(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionFailuresPanelComponent);
    fixture.componentRef.setInput('from', FROM);
    fixture.componentRef.setInput('sources', [
      sourceOverview({ sourceTeam: 'T03', deadLetteredWithoutDetail: 57 }),
      sourceOverview({ sourceTeam: 'T02', topic: 'courses.events', deadLetteredWithoutDetail: 0 }),
    ]);
    fixture.detectChanges();
  }

  function query(): PagedQuery<IngestionFailureFilters> {
    return fakes.failuresQuery[0]() as PagedQuery<IngestionFailureFilters>;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('init_opensOnTheUnresolvedErrors', async () => {
    // GIVEN / WHEN
    await createFixture();

    // THEN
    expect(query()).toEqual({
      from: FROM,
      page: 0,
      filters: { sourceTeam: '', status: 'FAILED', stage: '' },
    });
  });

  it('filters_haveNoFreeTextSearch', async () => {
    // GIVEN / WHEN
    await createFixture();

    // THEN
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-search-field')).toBeNull();
    expect(host.querySelectorAll('generic-select').length).toBe(3);
  });

  it('errorsBeforeV57_areCountedNeverListed', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.failures.set({ value: page([]) });
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('Hay 57 errores anteriores');
    expect(text()).toContain('Sin errores');
  });

  it('sourceFilter_onlyCountsTheErrorsWithoutDetailOfThatSource', async () => {
    // GIVEN
    await createFixture();
    fakes.failures.set({ value: page([]) });

    // WHEN
    fixture.componentRef.setInput('sourceTeam', 'T02');
    fixture.detectChanges();

    // THEN
    expect(text()).not.toContain('errores anteriores');
    expect(query().filters.sourceTeam).toBe('T02');
  });

  it('laterPage_keepsThePeriodItWasOpenedWith', async () => {
    // GIVEN
    await createFixture();
    fixture.componentInstance.page.set(1);
    expect(query().from).toBe(FROM);

    // WHEN
    fixture.componentRef.setInput('from', '2026-10-27T12:00:10.000Z');

    // THEN
    expect(query().from).toBe(FROM);
  });

  it('rows_speakInPlainWordsAndShowNoIdentifier', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.failures.set({ value: page([failure()]) });
    fixture.detectChanges();

    // THEN
    const row = fixture.componentInstance.rows()[0];
    expect(row['reason']).toBe('Datos con formato incorrecto');
    expect(row['status']).toBe('Sin resolver');
    expect(Object.values(row)).not.toContain('evt-1');
    expect(text()).not.toContain('evt-1');
    expect(fixture.componentInstance.columns().map(column => column.key)).toEqual([
      'failedAt',
      'source',
      'eventType',
      'reason',
      'status',
    ]);
  });

  it('row_opensWhatHappenedAndWhatToDoForTheSource', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fixture.componentInstance.selected.set(failure());
    fixture.detectChanges();

    // THEN
    const detail = fixture.componentInstance.detail();
    expect(detail?.causeKnown).toBe(true);
    expect(detail?.cause).toContain('no tienen el formato acordado');
    expect(detail?.action).toContain('equipo de Desafíos');
    expect(detail?.problem).toBe('Datos del evento');
    expect(detail?.attempts).toBeNull();
    expect(detail?.copy).toBe('Guardada en challenges.events.DLT');
  });

  it('drawer_keepsTheTechnicalDetailFoldedAndWithoutIdentifiers', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fixture.componentInstance.selected.set(failure());
    fixture.detectChanges();

    // THEN
    const drawer = (fixture.nativeElement as HTMLElement).ownerDocument.body;
    expect(drawer.querySelector('generic-disclosure')).not.toBeNull();
    expect(drawer.textContent).not.toContain('evt-1');
    expect(drawer.textContent).not.toContain('tema-03-desafios');
    expect(drawer.textContent).not.toContain('challenges-results-consumer');
  });

  it('processingError_saysTheCauseCouldNotBeDeterminedAndHowManyTries', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fixture.componentInstance.selected.set(
      failure({
        reasonCode: 'PROCESSING_ERROR',
        stage: 'PROCESSING',
        deadLettered: false,
        attempts: 10,
      }),
    );

    // THEN
    const detail = fixture.componentInstance.detail();
    expect(detail?.causeKnown).toBe(false);
    expect(detail?.attempts).toBe('Se intentó 10 veces antes de descartarlo.');
    expect(detail?.copy).toContain('No se guardó copia');
  });

  it('reloadFails_keepsTheRowsAndWarns', async () => {
    // GIVEN
    await createFixture();
    fakes.failures.set({ value: page([failure()]) });
    fixture.detectChanges();

    // WHEN
    fakes.failures.set({ error: new Error('down') });
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.rows().length).toBe(1);
    expect(text()).toContain('No se pudo actualizar la lista');
  });
});
