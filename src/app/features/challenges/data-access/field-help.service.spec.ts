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

const BASIC_FIELDS: HelpField[] = ['retries', 'approvalThreshold', 'difficulty'];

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

    // The basic fields and experience use plain, friendly wording (see the tests below).
    const fields = ADVANCED_FIELDS.filter(field => field !== 'xpMultiplier');

    expect(fields.filter(field => !help.text(field).includes('Qué hace:'))).toEqual([]);
    expect(fields.filter(field => !help.text(field).includes('Ojo:'))).toEqual([]);
    expect(
      [...BASIC_FIELDS, ...ADVANCED_FIELDS].filter(field => help.text(field).includes('{{')),
    ).toEqual([]);
  });

  it('explains the basic fields in plain words, without parameter codes', () => {
    const { help } = setup();

    for (const field of BASIC_FIELDS) {
      expect(help.text(field)).not.toMatch(/PAR-\d+|Backoffice|Qué hace:/);
    }
    expect(help.steps('approvalThreshold')).toEqual([
      'Puntaje que el alumno tiene que superar para aprobar, de 0 a 100.',
      'Por ejemplo, con 60 aprueba desde 61: un 60 justo no alcanza.',
    ]);
  });

  it('says when to use each advanced option, not only what it is', () => {
    const { help } = setup(null);

    expect(
      ADVANCED_FIELDS.filter(
        field => field !== 'xpMultiplier' && !help.text(field).includes('Cuándo:'),
      ),
    ).toEqual([]);
  });

  it('tells the retries ceiling as its own last step', () => {
    const { help } = setup();

    expect(help.steps('retries').at(-1)).toBe('Podés permitir hasta 4 reintentos.');
  });

  it('tells the experience of each difficulty as its own last step', () => {
    const { help } = setup();

    expect(help.steps('difficulty').at(-1)).toBe(
      'Hoy, al aprobar se ganan 100 puntos en Fácil, 250 en Medio y 500 en Difícil.',
    );
  });

  it('explains experience in points, in two steps, without the multiplier wording', () => {
    const { help } = setup();

    expect(help.steps('xpMultiplier')).toEqual([
      'Puntos de experiencia que otorgará el desafío al alumno; con 0 puntos no otorgará experiencia.',
      'Por defecto trae los puntos que Backoffice define para la dificultad elegida.',
    ]);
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

    expect(help.steps('retries')).toEqual([
      'Cuántas veces más puede volver a intentarlo el alumno si no aprueba en el primer intento.',
      'Con 0, el alumno tiene una sola oportunidad.',
    ]);
    expect(help.text('difficulty')).not.toContain('Hoy,');
  });

  it('shows a dash for a figure the catalog does not carry instead of "undefined"', () => {
    const { help } = setup({ ...FAKE_AUTHORING_PARAMETERS, xpByDifficulty: { easy: 100 } });

    const text = help.text('difficulty');
    expect(text).toContain('100 puntos en Fácil, — en Medio y — en Difícil');
    expect(text).not.toContain('undefined');
  });

  it('follows the parameters when they arrive or change later', () => {
    const { help, parameters } = setup(null);
    expect(help.text('retries')).not.toContain('Podés permitir');

    parameters.value.set({ ...FAKE_AUTHORING_PARAMETERS, maxRetries: 9 });

    expect(help.text('retries')).toContain('Podés permitir hasta 9 reintentos.');
  });

  it('names the help button after the field it explains', () => {
    const { help } = setup(null);

    expect(help.label('retries')).toBe('Ayuda sobre: Reintentos permitidos');
    expect(help.label('approvalThreshold')).toBe('Ayuda sobre: Puntaje mínimo de aprobación');
    expect(help.label('timeLimitMinutes')).toBe('Ayuda sobre: Límite de tiempo (minutos)');
  });
});
