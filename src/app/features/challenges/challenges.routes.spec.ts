import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../core/i18n/i18n-testing';
import { CHALLENGES_ROUTES } from './challenges.routes';
import { ChallengeDetailPageComponent } from './pages/challenge-detail-page/challenge-detail-page.component';
import { ChallengeListPageComponent } from './pages/challenge-list-page/challenge-list-page.component';

describe('CHALLENGES_ROUTES titles', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideSpanishI18n()],
    });
  });

  it('keeps the catalog root and detail paths unchanged', () => {
    const catalog = CHALLENGES_ROUTES.find(
      route => route.path === '' && route.pathMatch === 'full',
    );
    const detail = CHALLENGES_ROUTES.find(route => route.path === ':challengeId');

    expect(catalog?.component).toBe(ChallengeListPageComponent);
    expect(detail?.component).toBe(ChallengeDetailPageComponent);
  });

  it('offers no placeholder solve screen: students solve from the practical and theoretical flows', () => {
    expect(CHALLENGES_ROUTES.some(route => route.path === ':challengeId/submit')).toBe(false);
  });

  it('titles the catalog root with the localized catalog name', () => {
    const route = CHALLENGES_ROUTES.find(
      candidate => candidate.path === '' && candidate.pathMatch === 'full',
    );

    expect(typeof route?.title).toBe('function');
    const title = TestBed.runInInjectionContext(() => (route?.title as () => string)());
    expect(title).toBe('Catálogo de desafíos');
  });

  it('titles the challenge detail with the localized edit name', () => {
    const route = CHALLENGES_ROUTES.find(candidate => candidate.path === ':challengeId');

    expect(typeof route?.title).toBe('function');
    const title = TestBed.runInInjectionContext(() => (route?.title as () => string)());
    expect(title).toBe('Edición de desafío');
  });
});
