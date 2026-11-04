import { describe, expect, it } from 'vitest';

import {
  blockedFunctions,
  stackBlockCode,
  stackImpliedIds,
  technologyBlockCode,
} from './selection-compatibility';
import { TechnologyOption, WebStackOption } from './technology-selection.models';

function option(id: string, overrides: Partial<TechnologyOption> = {}): TechnologyOption {
  return {
    id,
    name: id,
    language: null,
    kind: 'backend',
    available: true,
    reason: null,
    combinations: [],
    ...overrides,
  };
}

function stack(id: string, overrides: Partial<WebStackOption> = {}): WebStackOption {
  return {
    id,
    technologyId: 'java',
    technology: 'Java',
    framework: 'spring_boot',
    persistence: null,
    available: true,
    reasonCode: null,
    ...overrides,
  };
}

const JAVA = option('java', { language: 'JAVA', name: 'Java' });
const CSHARP = option('csharp', { language: 'CSHARP', name: 'C#' });
const ANGULAR = option('angular', {
  language: 'TYPESCRIPT',
  framework: 'angular',
  kind: 'frontend',
  name: 'Angular',
});
const H2 = option('h2', { language: 'JAVA', kind: 'persistence', name: 'H2' });
const OPTIONS = [JAVA, CSHARP, ANGULAR, H2];

const SPRING = stack('spring-boot');
const SPRING_H2 = stack('spring-boot-jpa-h2', { persistence: 'jpa_h2' });
const ASPNET = stack('aspnet-core', {
  technologyId: 'csharp',
  technology: 'C#',
  framework: 'aspnet_core',
});

function input(selection: readonly string[], chosenStack: WebStackOption | null = null) {
  return { options: OPTIONS, selection, chosenStack };
}

describe('selection compatibility', () => {
  describe('ids a stack adds to the pick', () => {
    it('adds its own technology when it carries no database', () => {
      expect(stackImpliedIds(SPRING, OPTIONS)).toEqual(['java']);
    });

    it('adds the in-process database it carries', () => {
      expect(stackImpliedIds(SPRING_H2, OPTIONS)).toEqual(['java', 'h2']);
    });

    it('adds the technology of a C# stack', () => {
      expect(stackImpliedIds(ASPNET, OPTIONS)).toEqual(['csharp']);
    });
  });

  describe('a stack against the current pick', () => {
    it('is offered while nothing is picked, so the stack can come first', () => {
      expect(stackBlockCode(SPRING, input([]))).toBeNull();
    });

    it('requires its technology once the pick names another one', () => {
      expect(stackBlockCode(SPRING, input(['csharp']))).toBe('TECHNOLOGY_REQUIRED');
      expect(stackBlockCode(ASPNET, input(['java']))).toBe('TECHNOLOGY_REQUIRED');
      expect(stackBlockCode(SPRING, input(['angular']))).toBe('TECHNOLOGY_REQUIRED');
    });

    it('stays offered next to a frontend of its own language', () => {
      expect(stackBlockCode(SPRING, input(['java', 'angular']))).toBeNull();
    });

    it('is refused when the project already picked a database it does not carry', () => {
      expect(stackBlockCode(SPRING, input(['java', 'h2']))).toBe('PERSISTENCE_CONFLICT');
      expect(stackBlockCode(SPRING_H2, input(['java', 'h2']))).toBeNull();
    });

    it('keeps a stack without a database refused while the pick carries one', () => {
      expect(stackBlockCode(SPRING, input(['java', 'h2'], SPRING_H2))).toBe('PERSISTENCE_CONFLICT');
      expect(stackBlockCode(SPRING_H2, input(['java', 'h2'], SPRING_H2))).toBeNull();
    });
  });

  describe('a technology against the current pick', () => {
    it('keeps a technology that stands alone available while nothing else is picked', () => {
      expect(technologyBlockCode(CSHARP, input([]))).toBeNull();
    });

    it('refuses a technology that stands alone once another one is picked', () => {
      expect(technologyBlockCode(CSHARP, input(['java']))).toBe('STANDS_ALONE');
      expect(technologyBlockCode(CSHARP, input(['angular']))).toBe('STANDS_ALONE');
    });

    it('refuses every other technology once the one that stands alone is picked', () => {
      expect(technologyBlockCode(JAVA, input(['csharp']))).toBe('STANDS_ALONE');
      expect(technologyBlockCode(ANGULAR, input(['csharp']))).toBe('STANDS_ALONE');
      expect(technologyBlockCode(H2, input(['csharp']))).toBeNull();
    });

    it('refuses the database of a stack that brings none', () => {
      expect(technologyBlockCode(H2, input(['java'], SPRING))).toBe('STACK_WITHOUT_DATABASE');
      expect(technologyBlockCode(H2, input(['java'], SPRING_H2))).toBeNull();
    });

    it('keeps the database available when no stack was chosen', () => {
      expect(technologyBlockCode(H2, input(['java']))).toBeNull();
    });

    it('never refuses what is already picked, so it can always be taken out', () => {
      expect(technologyBlockCode(JAVA, input(['java', 'csharp']))).toBeNull();
      expect(technologyBlockCode(H2, input(['java', 'h2'], SPRING))).toBeNull();
    });
  });
});
describe('blockedFunctions', () => {
  it('leaves only the frontend when a backend language is already picked', () => {
    expect(blockedFunctions(['java', 'javascript'], OPTIONS, 'javascript')).toEqual(['BACKEND']);
  });

  it('leaves only the backend when a frontend is already picked', () => {
    expect(blockedFunctions(['angular', 'javascript'], OPTIONS, 'javascript')).toEqual([
      'FRONTEND',
    ]);
  });

  it('leaves no function free once both halves are picked', () => {
    expect(blockedFunctions(['java', 'angular', 'javascript'], OPTIONS, 'javascript')).toEqual([
      'BACKEND',
      'FRONTEND',
    ]);
  });

  it('never blocks the language on account of itself', () => {
    expect(blockedFunctions(['javascript'], OPTIONS, 'javascript')).toEqual([]);
    expect(blockedFunctions(['java'], OPTIONS, 'java')).toEqual([]);
  });
});
