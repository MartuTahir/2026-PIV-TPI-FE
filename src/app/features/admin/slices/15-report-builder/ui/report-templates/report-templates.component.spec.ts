import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReportConfig, ReportTemplate } from '../../../../data-access/reports.models';
import {
  APPLY_TEMPLATE_ACTION,
  DEFAULT_PERIOD_LABEL,
  PLATFORM_SCOPE_LABEL,
  RUN_TEMPLATE_ACTION,
  ReportTemplatesComponent,
} from './report-templates.component';

const CONFIG: ReportConfig = {
  courseId: 'CURS-2W2',
  metrics: ['APPROVAL_RATE'],
  groupBy: [],
  riskLevels: [],
  from: '2026-09-01',
  to: '2026-09-30',
};

const template = (overrides: Partial<ReportTemplate>): ReportTemplate => ({
  id: 1,
  name: 'Plantilla',
  courseId: 'CURS-2W2',
  config: CONFIG,
  favorite: false,
  ...overrides,
});

describe('ReportTemplatesComponent', () => {
  let fixture: ComponentFixture<ReportTemplatesComponent>;
  let component: ReportTemplatesComponent;
  let applied: ReportTemplate[];
  let runs: ReportTemplate[];

  async function render(templates: ReportTemplate[]): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ReportTemplatesComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportTemplatesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('templates', templates);
    applied = [];
    runs = [];
    component.templateApplied.subscribe(value => applied.push(value));
    component.templateRunRequested.subscribe(value => runs.push(value));
    fixture.detectChanges();
  }

  it('render_noTemplates_showsTheEmptyState', async () => {
    // GIVEN / WHEN
    await render([]);

    // THEN
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Todavía no guardaste plantillas',
    );
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-table')).toBeNull();
  });

  it('rows_favoritesFirstThenByName', async () => {
    // GIVEN / WHEN
    await render([
      template({ id: 1, name: 'Zeta', favorite: false }),
      template({ id: 2, name: 'Beta', favorite: true }),
      template({ id: 3, name: 'Alfa', favorite: false }),
    ]);

    // THEN
    expect(component.rows().map(row => row['name'])).toEqual(['Beta', 'Alfa', 'Zeta']);
  });

  it('rows_platformTemplate_showsThePlatformScope', async () => {
    // GIVEN / WHEN
    await render([template({ courseId: null, favorite: true })]);

    // THEN
    expect(component.rows()).toEqual([
      {
        id: 1,
        name: 'Plantilla',
        scope: PLATFORM_SCOPE_LABEL,
        period: '2026-09-01 a 2026-09-30',
        favorite: 'Sí',
      },
    ]);
  });

  it('rows_templateWithoutPeriod_showsTheBackendDefaultPeriod', async () => {
    // GIVEN: the period is optional in the backend, which then sends null dates
    const withoutPeriod = { ...CONFIG, from: null, to: null } as unknown as ReportConfig;

    // WHEN
    await render([template({ config: withoutPeriod })]);

    // THEN
    expect(component.rows()[0]['period']).toBe(DEFAULT_PERIOD_LABEL);
    expect(DEFAULT_PERIOD_LABEL).toBe('Últimos 30 días');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('null');
  });

  it('rows_templateWithHalfAPeriod_neverShowsNull', async () => {
    // GIVEN: without an end the backend closes the period today; without a
    // start it counts its default length back from the end
    const onlyStart = { ...CONFIG, to: null } as unknown as ReportConfig;
    const onlyEnd = { ...CONFIG, from: null } as unknown as ReportConfig;

    // WHEN
    await render([
      template({ id: 1, name: 'A', config: onlyStart }),
      template({ id: 2, name: 'B', config: onlyEnd }),
    ]);

    // THEN
    expect(component.rows().map(row => row['period'])).toEqual([
      'Desde 2026-09-01',
      'Últimos 30 días hasta 2026-09-30',
    ]);
  });

  it('render_rows_offersNoClientSideSearchWithoutLabel', async () => {
    // GIVEN / WHEN
    await render([template({})]);

    // THEN
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type="search"]')).toBeNull();
  });

  it('onAction_apply_emitsTheTemplateToLoad', async () => {
    // GIVEN
    await render([template({ id: 4, name: 'Cargar' })]);

    // WHEN
    component.onAction({ row: { id: 4 }, action: { id: APPLY_TEMPLATE_ACTION } });

    // THEN
    expect(applied.map(value => value.id)).toEqual([4]);
    expect(runs).toEqual([]);
  });

  it('onAction_run_emitsTheTemplateToRun', async () => {
    // GIVEN
    await render([template({ id: 5 })]);

    // WHEN
    component.onAction({ row: { id: 5 }, action: { id: RUN_TEMPLATE_ACTION } });

    // THEN
    expect(runs.map(value => value.id)).toEqual([5]);
    expect(applied).toEqual([]);
  });

  it('onAction_unknownRowOrAction_emitsNothing', async () => {
    // GIVEN
    await render([template({ id: 6 })]);

    // WHEN
    component.onAction({ row: { id: 99 }, action: { id: RUN_TEMPLATE_ACTION } });
    component.onAction({ row: { id: 6 }, action: { id: 'delete' } });

    // THEN
    expect(applied).toEqual([]);
    expect(runs).toEqual([]);
  });
});
