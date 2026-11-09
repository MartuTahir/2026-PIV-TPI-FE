import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { provideFakeLanguageCatalog } from '../practical-challenges/data-access/language-catalog-testing';
import { ChallengeType } from '../practical-challenges/data-access/practical-challenges.models';
import type { TechnologyOption } from '../practical-challenges/data-access/technology-selection.models';
import { TechnologySelectionStore } from '../practical-challenges/data-access/technology-selection.store';
import { provideFakeAuthoringParameters } from './authoring-parameters.testing';
import { createChallengeDraftForm } from './challenge-draft-form';

const URL = '/api/practical-challenge/technology-catalog/composition';

const ALGORITHMS = ChallengeType.AlgorithmsWithAutomaticTests;
const SQL_QUERY = ChallengeType.SqlQuery;
const BUG_HUNTING = ChallengeType.BugHunting;
const CODE_COMPLETION = ChallengeType.CodeCompletion;

function pair(challengeType: string): TechnologyOption['combinations'][number] {
  return {
    challengeType,
    frontendKind: 'none',
    persistenceKind: 'none',
    available: true,
    reason: null,
  };
}

const JAVA: TechnologyOption = {
  id: 'java',
  name: 'Java',
  language: 'JAVA',
  kind: 'backend',
  available: true,
  reason: null,
  combinations: [pair(ALGORITHMS), pair(BUG_HUNTING), pair(CODE_COMPLETION)],
};

const SQL: TechnologyOption = {
  id: 'sql-query',
  name: 'SQL',
  language: 'SQL',
  kind: 'neutral',
  available: true,
  reason: null,
  combinations: [pair(SQL_QUERY), pair(BUG_HUNTING), pair(CODE_COMPLETION)],
};

describe('createChallengeDraftForm', () => {
  let http: HttpTestingController;

  async function settle(): Promise<void> {
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
  }

  function resolvedSql(): object {
    return {
      catalog_version: 1,
      selection: ['sql-query'],
      status: 'RESOLVED',
      language: 'SQL',
      frontend_kind: 'NONE',
      composition_version: 1,
      components: [],
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeLanguageCatalog([], { options: [JAVA, SQL] }),
        provideFakeAuthoringParameters(),
        provideSpanishI18n(),
        TechnologySelectionStore,
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function build(): {
    form: ReturnType<typeof createChallengeDraftForm>;
    store: TechnologySelectionStore;
  } {
    const store = TestBed.inject(TechnologySelectionStore);
    const form = TestBed.runInInjectionContext(() => createChallengeDraftForm());
    return { form, store };
  }

  const optionValues = (form: ReturnType<typeof createChallengeDraftForm>): string[] =>
    form.practicalTypeOptions().map(option => String(option.value));

  async function tickSql(
    form: ReturnType<typeof createChallengeDraftForm>,
    store: TechnologySelectionStore,
  ): Promise<void> {
    form.practicalType.set(ALGORITHMS);
    await settle();
    store.toggle('sql-query', true);
    await settle();
    http.expectOne(URL).flush(resolvedSql());
    await settle();
  }

  it('moves to the SQL query and offers only what SQL accepts while SQL is ticked', async () => {
    const { form, store } = build();
    await tickSql(form, store);

    expect(form.practicalType()).toBe(SQL_QUERY);
    expect(form.programmingLanguage()).toBe('SQL');
    expect(optionValues(form)).toEqual([SQL_QUERY, BUG_HUNTING, CODE_COMPLETION]);
  });

  it('leaves the modality among the options once the SQL pick is emptied', async () => {
    const { form, store } = build();
    await tickSql(form, store);

    store.toggle('sql-query', false);
    await settle();

    expect(store.selection()).toEqual([]);
    expect(form.practicalType()).toBe(ALGORITHMS);
    expect(optionValues(form)).toContain(ALGORITHMS);
  });

  it('does not keep narrowing the options by the language SQL resolved', async () => {
    const { form, store } = build();
    await tickSql(form, store);

    store.toggle('sql-query', false);
    await settle();

    expect(form.programmingLanguage()).toBe('JAVA');
    expect(form.frontendKind()).toBe('none');
    expect(optionValues(form)).toEqual([ALGORITHMS, BUG_HUNTING, CODE_COMPLETION]);
    expect(form.pendingType()).toBeNull();
  });
});

describe('createChallengeDraftForm exam AI ceiling', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeLanguageCatalog([], { options: [JAVA] }),
        provideFakeAuthoringParameters(),
        provideSpanishI18n(),
        TechnologySelectionStore,
      ],
    });
  });

  const build = (): ReturnType<typeof createChallengeDraftForm> =>
    TestBed.runInInjectionContext(() => createChallengeDraftForm());

  it('starts without a ceiling and sends the one the docent chose with the AI on', () => {
    const form = build();
    expect(form.settings().assessmentAiCeiling).toBeUndefined();

    form.settings.update(current => ({ ...current, assessmentAiCeiling: 'ASSISTED' }));

    expect(form.settingsToSend(true)).toMatchObject({
      llmAllowed: true,
      assessmentAiCeiling: 'ASSISTED',
    });
  });

  it('sends a null ceiling when the challenge does not allow the AI', () => {
    const form = build();
    form.settings.update(current => ({ ...current, assessmentAiCeiling: 'AGENT' }));

    expect(form.settingsToSend(false)).toMatchObject({
      llmAllowed: false,
      assessmentAiCeiling: null,
    });
  });
});
