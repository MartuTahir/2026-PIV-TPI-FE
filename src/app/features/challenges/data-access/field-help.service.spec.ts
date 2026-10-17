import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { AuthoringParameters } from '../types/challenge-response';
import { AuthoringParametersService } from './authoring-parameters.service';
import {
  FAKE_AUTHORING_PARAMETERS,
  FakeAuthoringParametersService,
  provideFakeAuthoringParameters,
} from './authoring-parameters.testing';
import { FieldHelpService, HelpField } from './field-help.service';

const BASIC_FIELDS: HelpField[] = ['retries', 'approvalThreshold', 'difficulty', 'mandatory'];

const ADVANCED_FIELDS: HelpField[] = [
  'timeLimitMinutes',
  'onTimeLimit',
  'cooldownMinutes',
  'latePolicy',
  'latePenaltyPercent',
  'gradingMode',
  'maxScore',
  'thresholdInclusive',
  'scoreRounding',
  'countedAttempt',
  'retryPenaltyPercent',
  'coins',
  'xpMultiplier',
  'qualityVariationEnabled',
  'aiAdjustmentEnabled',
  'itemsAllowed',
  'allowedItemEffects',
  'maxItemsPerAttempt',
  'llmAllowed',
  'resultsVisibility',
];

describe('FieldHelpService', () => {
  function setup(initial: AuthoringParameters | null = FAKE_AUTHORING_PARAMETERS): {
    help: FieldHelpService;
    parameters: FakeAuthoringParametersService;
  } {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideFakeAuthoringParameters(initial)],
    });
    return {
      help: TestBed.inject(FieldHelpService),
      parameters: TestBed.inject(
        AuthoringParametersService,
      ) as unknown as FakeAuthoringParametersService,
    };
  }

  it('explains every field with what it does, what to watch out for and no loose placeholder', () => {
    const { help } = setup(null);

    const fields = [...BASIC_FIELDS, ...ADVANCED_FIELDS];

    expect(fields.filter(field => !help.text(field).includes('Qué hace:'))).toEqual([]);
    expect(fields.filter(field => !help.text(field).includes('Ojo:'))).toEqual([]);
    expect(fields.filter(field => help.text(field).includes('{{'))).toEqual([]);
  });

  it('says when to use each advanced option, not only what it is', () => {
    const { help } = setup(null);

    expect(ADVANCED_FIELDS.filter(field => !help.text(field).includes('Cuándo:'))).toEqual([]);
  });

  it('adds the PAR-13 ceiling to the retries help', () => {
    const { help } = setup();

    expect(help.text('retries')).toContain('PAR-13): máximo 4 reintentos');
  });

  it('adds the PAR-01 base experience to difficulty and to the multiplier', () => {
    const { help } = setup();

    for (const field of ['difficulty', 'xpMultiplier'] as const) {
      expect(help.text(field)).toContain('PAR-01');
      expect(help.text(field)).toContain('fácil 100 · medio 250 · difícil 500');
    }
  });

  it('adds the PAR-04, PAR-05 and PAR-02 figures to the options they govern', () => {
    const { help } = setup();

    expect(help.text('qualityVariationEnabled')).toContain('PAR-04): variación de hasta 15 %');
    expect(help.text('aiAdjustmentEnabled')).toContain('PAR-05): bono o penalización de 20 %');
    expect(help.text('llmAllowed')).toContain('baja 10 · media 20 · alta 30');
  });

  it('leaves out the Backoffice line for options that have no Backoffice figure', () => {
    const { help } = setup();

    const fields = ['coins', 'cooldownMinutes', 'latePolicy', 'resultsVisibility'] as const;

    expect(fields.filter(field => help.text(field).includes('Hoy en Backoffice'))).toEqual([]);
  });

  it('keeps the static explanation when the engine does not expose the parameters', () => {
    const { help } = setup(null);

    expect(help.text('retries')).toContain('Qué hace:');
    expect(help.text('retries')).not.toContain('Hoy en Backoffice');
    expect(help.text('difficulty')).not.toContain('PAR-01');
  });

  it('shows a dash for a figure the catalog does not carry instead of "undefined"', () => {
    const { help } = setup({ ...FAKE_AUTHORING_PARAMETERS, xpByDifficulty: { easy: 100 } });

    const text = help.text('difficulty');
    expect(text).toContain('fácil 100 · medio — · difícil —');
    expect(text).not.toContain('undefined');
  });

  it('follows the parameters when they arrive or change later', () => {
    const { help, parameters } = setup(null);
    expect(help.text('retries')).not.toContain('máximo');

    parameters.value.set({ ...FAKE_AUTHORING_PARAMETERS, maxRetries: 9 });

    expect(help.text('retries')).toContain('máximo 9 reintentos');
  });

  it('names the help button after the field it explains', () => {
    const { help } = setup(null);

    expect(help.label('retries')).toBe('Ayuda sobre: Reintentos permitidos');
    expect(help.label('approvalThreshold')).toBe('Ayuda sobre: Puntaje de aprobación');
    expect(help.label('timeLimitMinutes')).toBe('Ayuda sobre: Límite de tiempo (minutos)');
  });
});
