import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BaseTemplate } from '../../data-access/catalog-manage.models';
import { TemplateDetailsComponent } from './template-details.component';

/**
 * Templates as `GET /api/market/templates` returns them: `coinPrice` leads the
 * parameter list, the boost parameters carry conditions, and every default that
 * does not apply comes back as `null`.
 */
const SHIELD_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-shield-base',
  itemType: 'SHIELD',
  name: 'Escudo Base',
  description: 'Protege al alumno cuando falla un desafío.',
  icon: 'shield-rune',
  defaultCoinPrice: 350,
  parameters: [
    { name: 'coinPrice', label: 'Precio en monedas', type: 'INTEGER', required: true, minValue: 1 },
    {
      name: 'charges',
      label: 'Cargas (intentos fallidos que absorbe)',
      type: 'INTEGER',
      required: true,
      minValue: 1,
    },
    {
      name: 'applicableChallenges',
      label: 'Desafíos donde aplica',
      type: 'ENUM',
      required: true,
      allowedValues: ['ALL', 'THEORETICAL_ONLY', 'PRACTICAL_ONLY', 'NO_EXAMS'],
    },
  ],
  defaultConfiguration: {
    charges: 2,
    applicableChallenges: 'PRACTICAL_ONLY',
    multiplier: null,
    boostMode: null,
    durationMinutes: null,
    attempts: null,
    consumptionRule: null,
    livesGranted: null,
    effectSummary: null,
  },
};

const BOOST_XP_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-boost-xp',
  itemType: 'BOOST_XP',
  name: 'Elixir de Sabiduría (XP)',
  defaultCoinPrice: 400,
  parameters: [
    { name: 'coinPrice', label: 'Precio en monedas', type: 'INTEGER', required: true, minValue: 1 },
    { name: 'multiplier', label: 'Multiplicador', type: 'DECIMAL', required: true, minValue: 1.1 },
    {
      name: 'boostMode',
      label: 'Modo de duración',
      type: 'ENUM',
      required: true,
      allowedValues: ['TTL', 'PER_EXAM'],
    },
    {
      name: 'durationMinutes',
      label: 'Duración en minutos',
      type: 'INTEGER',
      required: true,
      minValue: 1,
      appliesWhen: { parameter: 'boostMode', value: 'TTL' },
    },
    {
      name: 'consumptionRule',
      label: 'Regla de consumo de intentos',
      type: 'ENUM',
      required: true,
      allowedValues: ['ALWAYS_CONSUME', 'CONSUME_ON_PASS_ONLY'],
      appliesWhen: { parameter: 'boostMode', value: 'PER_EXAM' },
    },
  ],
  defaultConfiguration: {
    charges: null,
    applicableChallenges: null,
    multiplier: 1.5,
    boostMode: 'TTL',
    durationMinutes: 120,
    attempts: null,
    consumptionRule: null,
    livesGranted: null,
    effectSummary: null,
  },
};

describe('TemplateDetailsComponent', () => {
  let fixture: ComponentFixture<TemplateDetailsComponent>;
  let component: TemplateDetailsComponent;
  let compiled: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TemplateDetailsComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TemplateDetailsComponent);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
  });

  function render(template: BaseTemplate): void {
    fixture.componentRef.setInput('template', template);
    fixture.detectChanges();
  }

  // CA1: the professor sees what each template lets them configure.
  it('lists one row per configurable parameter, with its type and whether it is required', () => {
    render(SHIELD_TEMPLATE);

    const rows = component.parameterRows();
    expect(rows.map(row => row['parameter'])).toEqual([
      'Precio en monedas',
      'Cargas (intentos fallidos que absorbe)',
      'Desafíos donde aplica',
    ]);
    expect(rows[1]['type']).toBe('Número entero');
    expect(rows[1]['required']).toBe('Sí');
    expect(rows[2]['type']).toBe('Opción de una lista');
    expect(compiled.textContent).toContain('Cargas (intentos fallidos que absorbe)');
  });

  // CA2: every template reports its parameters and the values they accept.
  it('spells out the accepted values of an enum parameter', () => {
    render(BOOST_XP_TEMPLATE);

    const boostMode = component
      .parameterRows()
      .find(row => row['parameter'] === 'Modo de duración');
    expect(boostMode?.['allowed']).toBe('Por tiempo (duración) · Por intento de examen');
    expect(boostMode?.['minimum']).toBe('—');
  });

  it('writes a condition with the label of the parameter it depends on', () => {
    render(BOOST_XP_TEMPLATE);

    const rows = component.parameterRows();
    expect(rows.find(row => row['parameter'] === 'Duración en minutos')?.['appliesWhen']).toBe(
      'Modo de duración = Por tiempo (duración)',
    );
    expect(
      rows.find(row => row['parameter'] === 'Regla de consumo de intentos')?.['appliesWhen'],
    ).toBe('Modo de duración = Por intento de examen');
  });

  it('marks a parameter without a condition as always applicable', () => {
    render(SHIELD_TEMPLATE);

    expect(component.parameterRows().every(row => row['appliesWhen'] === 'Siempre')).toBe(true);
  });

  it('falls back to a dash instead of an empty cell when a parameter has no allowed values', () => {
    render(SHIELD_TEMPLATE);

    expect(component.parameterRows()[0]['allowed']).toBe('—');
  });

  it('shows the typical configuration, skipping the fields the backend leaves null', () => {
    render(BOOST_XP_TEMPLATE);

    expect(component.configurationEntries()).toEqual([
      { label: 'Multiplicador', value: '1.5' },
      { label: 'Modo de duración', value: 'Por tiempo (duración)' },
      { label: 'Duración (minutos)', value: '120' },
    ]);
    expect(compiled.textContent).not.toContain('null');
  });

  it('leaves the backend effect summary out of the typical configuration', () => {
    render({
      ...SHIELD_TEMPLATE,
      defaultConfiguration: { ...SHIELD_TEMPLATE.defaultConfiguration, effectSummary: 'Absorbs 2' },
    });

    expect(component.configurationEntries().map(entry => entry.label)).toEqual([
      'Cargas',
      'Desafíos donde aplica',
    ]);
  });
});
