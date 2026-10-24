import { describe, expect, it } from 'vitest';
import {
  ChallengeCreateFormValues,
  exportChallenge,
  parseImport,
} from './challenge-import-export.util';

const catalogs = {
  modalities: ['ALGORITHMS_WITH_AUTOMATIC_TESTS'],
  languages: ['JAVA'],
  retiredModalities: ['OLD_MODE'],
  retiredLanguages: [],
  xpByDifficulty: { easy: 100, medium: 250, hard: 500 },
};
const file = {
  format: 'tpi.challenge-create/v1',
  title: 'Ordenamiento',
  description: '',
  type: 'PRACTICAL',
  difficulty: 'MEDIUM',
  retries: 2,
  approvalThreshold: 60,
  opensDate: null,
  opensTime: null,
  dueDate: '2026-10-29',
  dueTime: '23:59',
  practical: { language: 'JAVA', practicalType: 'ALGORITHMS_WITH_AUTOMATIC_TESTS' },
  settings: {
    timeLimitMinutes: null,
    onTimeLimit: null,
    gradingMode: 'AUTOMATIC',
    itemsAllowed: true,
    scoreRounding: 'HALF_UP',
    coins: 50,
    xpPoints: 500,
  },
};

const formValues: ChallengeCreateFormValues = {
  title: 'Desafío de inserción',
  description: '',
  type: 'THEORETICAL',
  difficulty: 'MEDIUM',
  retries: 0,
  approvalThreshold: 60,
  opensDate: null,
  opensTime: null,
  dueDate: null,
  dueTime: null,
  practicalType: null,
  language: null,
  timeLimitMinutes: null,
  onTimeLimit: null,
  gradingMode: 'AUTOMATIC',
  itemsAllowed: true,
  scoreRounding: 'HALF_UP',
  coins: 50,
  xpMultiplier: 1,
  tutorEnabled: false,
  evaluatorEnabled: false,
};

describe('challenge import/export', () => {
  it('imports valid data and converts XP points to a multiplier', () => {
    const result = parseImport(JSON.stringify(file), catalogs);
    expect(result.ok).toBe(true);
    expect(result.values?.xpMultiplier).toBe(2);
  });

  it('converts imported legacy plain description to stored HTML', () => {
    const result = parseImport(
      JSON.stringify({ ...file, description: 'Primera\nSegunda' }),
      catalogs,
    );
    expect(result.values?.description).toBe('<p>Primera<br>Segunda</p>');
  });

  it('sanitizes imported HTML before storing it', () => {
    const result = parseImport(
      JSON.stringify({ ...file, description: '<p onclick="bad()">Bien</p><script>bad()</script>' }),
      catalogs,
    );
    expect(result.values?.description).toBe('<p>Bien</p>');
  });

  it('rejects invalid data atomically without returning partial values', () => {
    const result = parseImport(JSON.stringify({ ...file, title: 'x'.repeat(101) }), catalogs);
    expect(result.ok).toBe(false);
    expect(result.values).toBeNull();
    expect(result.errors).toContain('challengeCreate.io.errors.tooLong');
  });

  it('warns when an imported modality has been retired', () => {
    const retired = { ...file, practical: { ...file.practical, practicalType: 'OLD_MODE' } };
    const result = parseImport(JSON.stringify(retired), catalogs);
    expect(result.ok).toBe(true);
    expect(result.warnings).toContain('challengeCreate.io.warnings.retiredModality');
  });

  it('keeps an unknown catalog language usable with the current default', () => {
    const imported = { ...file, practical: { ...file.practical, language: 'RUST' } };
    const result = parseImport(JSON.stringify(imported), catalogs);
    expect(result.ok).toBe(true);
    expect(result.values?.language).toBe('JAVA');
    expect(result.warnings).toContain('challengeCreate.io.warnings.unknownLanguage');
  });

  it('imports back every two-decimal XP multiplier it exports', () => {
    const refused: number[] = [];
    for (let hundredths = 0; hundredths <= 1000; hundredths++) {
      const xpMultiplier = hundredths / 100;
      const exported = exportChallenge({ ...formValues, xpMultiplier });
      const result = parseImport(exported.json, catalogs);
      if (!result.ok || result.values?.xpMultiplier !== xpMultiplier) refused.push(xpMultiplier);
    }
    expect(refused).toEqual([]);
  });

  it('still refuses an XP multiplier with three decimals', () => {
    const result = parseImport(
      JSON.stringify({
        ...file,
        settings: { ...file.settings, xpPoints: null, xpMultiplier: 1.115 },
      }),
      catalogs,
    );
    expect(result.errors).toContain('challengeCreate.io.errors.xpMultiplier');
  });

  it('exports a filename slug without accents', () => {
    expect(exportChallenge(formValues).filename).toBe('desafio-de-insercion.json');
  });
});
