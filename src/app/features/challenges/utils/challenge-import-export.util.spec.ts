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
  xp: null,
  xpSemantics: 'FLAT',
  tutorEnabled: false,
  evaluatorEnabled: false,
};

describe('challenge import/export', () => {
  it('imports valid data and keeps the XP points as the maximum XP', () => {
    const result = parseImport(JSON.stringify(file), catalogs);
    expect(result.ok).toBe(true);
    expect(result.values?.xp).toBe(500);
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

  it('keeps an imported Markdown description as written', () => {
    const result = parseImport(
      JSON.stringify({ ...file, description: 'Primera **negrita**\n\n- Segunda' }),
      catalogs,
    );
    expect(result.values?.description).toBe('Primera **negrita**\n\n- Segunda');
  });

  it('rejects an imported description over the limit', () => {
    const result = parseImport(
      JSON.stringify({ ...file, description: 'x'.repeat(20001) }),
      catalogs,
    );
    expect(result.ok).toBe(false);
    expect(result.errors).toContain('challengeCreate.io.errors.tooLong');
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

  it('imports back every XP of the difficulty range it exports', () => {
    const refused: number[] = [];
    for (let xp = 250; xp <= 500; xp++) {
      const exported = exportChallenge({ ...formValues, xp });
      const result = parseImport(exported.json, catalogs);
      if (!result.ok || result.values?.xp !== xp) refused.push(xp);
    }
    expect(refused).toEqual([]);
    expect(parseImport(exportChallenge(formValues).json, catalogs).values?.xp).toBeNull();
  });

  it('preserves flat XP semantics on export and import', () => {
    const flatValues = { ...formValues, xp: 300, xpSemantics: 'FLAT' as const };
    const imported = parseImport(exportChallenge(flatValues).json, catalogs);

    expect(imported.values).toMatchObject({ xp: 300, xpSemantics: 'FLAT' });
  });

  it('imports legacy multiplier rewards as flat XP', () => {
    const legacyFile = {
      ...file,
      settings: { ...file.settings, xpPoints: null, xpMultiplier: 1.5 },
    };
    const imported = parseImport(JSON.stringify(legacyFile), catalogs);

    expect(imported.values).toMatchObject({ xp: 375, xpSemantics: 'FLAT' });
  });

  it('recognizes a legacy multiplier when xpPoints is omitted', () => {
    const legacyFile = {
      ...file,
      settings: { ...file.settings, xpPoints: undefined, xpMultiplier: 1.5 },
    };
    const imported = parseImport(JSON.stringify(legacyFile), catalogs);

    expect(imported.values).toMatchObject({ xp: 375, xpSemantics: 'FLAT' });
  });

  it('refuses XP outside the range of the difficulty', () => {
    for (const xpPoints of [249, 501, 300.5]) {
      const result = parseImport(
        JSON.stringify({ ...file, settings: { ...file.settings, xpPoints } }),
        catalogs,
      );
      expect(result.errors).toContain('challengeCreate.io.errors.xpPoints');
    }
  });

  it('turns the multiplier of an older file into points', () => {
    const legacy = (xpMultiplier: number): string =>
      JSON.stringify({ ...file, settings: { ...file.settings, xpPoints: null, xpMultiplier } });

    expect(parseImport(legacy(1.5), catalogs).values?.xp).toBe(375);
    expect(parseImport(legacy(1), catalogs).values?.xp).toBeNull();
  });

  it('clamps legacy XP to the difficulty range and warns when adjusted', () => {
    const legacy = (difficulty: string, xpMultiplier: number): string =>
      JSON.stringify({
        ...file,
        difficulty,
        settings: { ...file.settings, xpPoints: null, xpMultiplier },
      });
    const cases = [
      ['MEDIUM', 0.5, 250],
      ['MEDIUM', 3, 500],
      ['ADVANCED', 0.5, 500],
      ['BASIC', 3, 250],
    ] as const;

    for (const [difficulty, multiplier, expectedXp] of cases) {
      const result = parseImport(legacy(difficulty, multiplier), catalogs);
      expect(result.ok).toBe(true);
      expect(result.values?.xp).toBe(expectedXp);
      expect(result.warnings).toContain('challengeCreate.io.warnings.xpAdjusted');
    }

    const zeroMedium = parseImport(legacy('MEDIUM', 0), catalogs);
    expect(zeroMedium.values?.xp).toBe(250);
    expect(zeroMedium.warnings).toContain('challengeCreate.io.warnings.xpZeroAdjusted');
    expect(zeroMedium.warnings).not.toContain('challengeCreate.io.warnings.xpAdjusted');

    const zeroAdvanced = parseImport(legacy('ADVANCED', 0), catalogs);
    expect(zeroAdvanced.values?.xp).toBe(500);
    expect(zeroAdvanced.warnings).toContain('challengeCreate.io.warnings.xpZeroAdjusted');
    expect(zeroAdvanced.warnings).not.toContain('challengeCreate.io.warnings.xpAdjusted');

    const zeroBasic = parseImport(legacy('BASIC', 0), catalogs);
    expect(zeroBasic.values?.xp).toBe(0);
    expect(zeroBasic.warnings).not.toContain('challengeCreate.io.warnings.xpZeroAdjusted');
    expect(zeroBasic.warnings).not.toContain('challengeCreate.io.warnings.xpAdjusted');

    const inRange = parseImport(legacy('MEDIUM', 1.5), catalogs);
    expect(inRange.values?.xp).toBe(375);
    expect(inRange.warnings).not.toContain('challengeCreate.io.warnings.xpAdjusted');

    const standard = parseImport(legacy('MEDIUM', 1), catalogs);
    expect(standard.values?.xp).toBeNull();
    expect(standard.warnings).not.toContain('challengeCreate.io.warnings.xpAdjusted');
  });

  it('accepts every two-decimal multiplier an older export could write', () => {
    const refused: number[] = [];
    for (let hundredths = 0; hundredths <= 1000; hundredths++) {
      const xpMultiplier = hundredths / 100;
      const result = parseImport(
        JSON.stringify({ ...file, settings: { ...file.settings, xpPoints: null, xpMultiplier } }),
        catalogs,
      );
      if (!result.ok) refused.push(xpMultiplier);
    }
    expect(refused).toEqual([]);
  });

  it('rejects legacy XP multipliers outside the old format domain', () => {
    for (const xpMultiplier of [10.5, 1.234]) {
      const result = parseImport(
        JSON.stringify({ ...file, settings: { ...file.settings, xpPoints: null, xpMultiplier } }),
        catalogs,
      );
      expect(result.ok).toBe(false);
      expect(result.values).toBeNull();
      expect(result.errors).toContain('challengeCreate.io.errors.xpConversion');
    }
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
