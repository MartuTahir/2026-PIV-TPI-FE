import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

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

  it('reads the pending appeals and their count', () => {
    const { resource } = setup();

    const paths = resource.mock.calls.map(call => (call[0] as () => string)());

    expect(paths).toEqual([APPEALS_PATH, APPEALS_COUNT_PATH]);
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

  it('reloads the list and the count together', () => {
    const { service } = setup();

    service.reload();

    expect(service.pending.reload).toHaveBeenCalled();
    expect(service.count.reload).toHaveBeenCalled();
  });
});
