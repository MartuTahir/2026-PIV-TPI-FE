import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';

beforeEach(() =>
  TestBed.configureTestingModule({
    providers: [
      { provide: CohortContextFacade, useValue: { cohort: () => null, isLoading: () => false } },
    ],
  }),
);

import {
  APPEALS_COUNT_PATH,
  APPEALS_PATH,
  AppealQueueService,
  resolveAppealEndpoint,
} from './appeal-queue.service';

describe('AppealQueueService (HU122)', () => {
  const setup = (): {
    service: AppealQueueService;
    post: ReturnType<typeof vi.fn>;
    resource: ReturnType<typeof vi.fn>;
  } => {
    const post = vi.fn().mockReturnValue(of({}));
    const resource = vi.fn().mockReturnValue({ reload: vi.fn() });
    TestBed.configureTestingModule({
      providers: [
        AppealQueueService,
        { provide: HttpGenericService, useValue: { post, resource } },
      ],
    });
    return { service: TestBed.inject(AppealQueueService), post, resource };
  };

  it('builds the professor paths under the corrections', () => {
    expect(APPEALS_PATH).toBe('/theoretical-challenge/corrections/appeals');
    expect(APPEALS_COUNT_PATH).toBe('/theoretical-challenge/corrections/appeals/count');
    expect(resolveAppealEndpoint('ap-1')).toBe(
      '/theoretical-challenge/corrections/appeals/ap-1/resolve',
    );
  });

  it('reads the pending appeals', () => {
    const { resource } = setup();

    const paths = resource.mock.calls.map(call => (call[0] as () => string)());

    expect(paths).toEqual([APPEALS_PATH]);
  });

  it('filtra la cola por cohorte', () => {
    TestBed.overrideProvider(CohortContextFacade, {
      useValue: { cohort: () => ({ id: 'cohort-1' }), isLoading: () => false },
    });
    const { resource } = setup();
    expect((resource.mock.calls[0]?.[0] as () => string)()).toBe(
      `${APPEALS_PATH}?cohortId=cohort-1`,
    );
  });

  it('no pide la cola mientras carga el curso', () => {
    TestBed.overrideProvider(CohortContextFacade, {
      useValue: { cohort: () => null, isLoading: () => true },
    });
    const { resource } = setup();
    expect((resource.mock.calls[0]?.[0] as () => string | undefined)()).toBeUndefined();
  });

  it('resolves an appeal with the decision, the new grade and the answer, without a toast', () => {
    const { service, post } = setup();

    service
      .resolve('ap-1', { decision: 'MODIFIED', points: 20, teacherResponse: 'Tenés razón' })
      .subscribe();

    expect(post).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/appeals/ap-1/resolve',
      { decision: 'MODIFIED', points: 20, teacherResponse: 'Tenés razón' },
      expect.anything(),
    );
    const options = post.mock.calls[0][2] as { context: { get: (token: unknown) => unknown } };
    expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reloads the list', () => {
    const { service } = setup();

    service.reload();

    expect(service.pending.reload).toHaveBeenCalled();
  });
});
