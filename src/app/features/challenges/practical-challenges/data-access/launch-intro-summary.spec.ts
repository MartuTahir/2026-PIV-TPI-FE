import { TestBed } from '@angular/core/testing';

import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { introFacts, IntroRules } from '../../../courses/data-access/challenge-intro-facts';
import { ChallengeIntroService } from '../../../courses/data-access/challenge-intro.service';
import { CohortGradesService } from '../../../courses/data-access/cohort-grades.service';
import { launchIntroSummary } from './launch-intro-summary';

describe('launchIntroSummary', () => {
  it('shows the same effective rules as the introduction and honors helper overrides', () => {
    const intro = {
      challengeId: 'c',
      title: 'Challenge',
      description: null,
      type: 'PRACTICAL' as const,
      difficulty: 'BASIC',
      retries: 8,
      timeLimitMinutes: 30,
      dueDate: null,
      approvalThreshold: null,
      thresholdInclusive: null,
      xp: null,
      coins: null,
      itemsAllowed: true,
      llmAllowed: true,
    };
    const resource = { hasValue: () => true, value: () => intro };
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: ChallengeIntroService, useValue: { intro: () => resource } },
        {
          provide: CohortGradesService,
          useValue: { ownBreakdown: () => ({ hasValue: () => false }) },
        },
      ],
    });
    const rules: IntroRules = {
      retries: 2,
      timeLimitMinutes: 0,
      used: 1,
      isExam: true,
      livesPolicy: null,
      itemsAllowed: false,
      llmAllowed: false,
    };
    const summary = TestBed.runInInjectionContext(() =>
      launchIntroSummary(
        () => 'course',
        () => 'c',
        () => rules,
      ),
    );
    const i18n = TestBed.inject(I18nPort);
    const expected = introFacts(
      intro,
      (key, params) => i18n.t('courses.challengeIntro.' + key, params),
      rules,
      value => value,
    );
    expect(summary.facts()).toEqual(expected);
    expect(summary.helpers()).toEqual([]);
    const unknownItems = TestBed.runInInjectionContext(() =>
      launchIntroSummary(
        () => 'course',
        () => 'c',
        () => ({ ...rules, itemsAllowed: null }),
      ),
    );
    expect(unknownItems.helpers()).toEqual([]);
  });
});
