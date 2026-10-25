import { describe, expect, it } from 'vitest';
import {
  ChallengeCreateFormValues,
  exportChallenge,
  parseImport,
} from './challenge-import-export.util';

const catalogs = {
  modalities: ['ALGORITHMS_WITH_AUTOMATIC_TESTS'],
  languages: ['JAVA'],
  frontendKindsByLanguage: { JAVA: ['none', 'angular'] },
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
  practicalType: null,
  language: null,
  frontendKind: null,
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
    expect(result.values?.frontendKind).toBe('none');
  });

  it('round-trips the frontend selected for a practical challenge', () => {
    const practicalValues: ChallengeCreateFormValues = {
      ...formValues,
      type: 'PRACTICAL',
      practicalType: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
      language: 'JAVA',
      frontendKind: 'angular',
    };

    const result = parseImport(exportChallenge(practicalValues).json, catalogs);

    expect(result.values?.frontendKind).toBe('angular');
  });

  it('falls back to no frontend when an imported frontend is unavailable', () => {
    const imported = {
      ...file,
      practical: { ...file.practical, frontendKind: 'react' },
    };

    const result = parseImport(JSON.stringify(imported), catalogs);

    expect(result.values?.frontendKind).toBe('none');
    expect(result.warnings).toContain('challengeCreate.io.warnings.unknownFrontend');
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

  it('ignores the opening and due dates of an older file, even invalid ones', () => {
    const legacy = {
      ...file,
      opensDate: '2026-02-31',
      opensTime: 'late',
      dueDate: '2026-13-01',
      dueTime: 7,
    };
    const result = parseImport(JSON.stringify(legacy), catalogs);

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(Object.keys(result.values ?? {})).not.toEqual(
      expect.arrayContaining(['opensDate', 'dueDate']),
    );
  });

  it('does not export the opening or due dates', () => {
    const exported = JSON.parse(exportChallenge(formValues).json) as Record<string, unknown>;

    for (const key of ['opensDate', 'opensTime', 'dueDate', 'dueTime']) {
      expect(exported).not.toHaveProperty(key);
    }
  });

  it('rejects optional boolean settings that are not booleans', () => {
    for (const bad of ['yes', 1, null]) {
      for (const key of ['tutorEnabled', 'evaluatorEnabled']) {
        const result = parseImport(
          JSON.stringify({ ...file, settings: { ...file.settings, [key]: bad } }),
          catalogs,
        );
        expect(result.ok).toBe(false);
      }
    }
  });

  it('exports a filename slug without accents', () => {
    expect(exportChallenge(formValues).filename).toBe('desafio-de-insercion.json');
  });
});
