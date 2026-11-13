import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nPort } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';
import { AssistantTokenCapsRequest } from '../../data-access/assistant-token-caps.models';
import {
  AssistantTokenCapsService,
  AssistantTokenCapsWriteError,
} from '../../data-access/assistant-token-caps.service';

import { ChallengeRubricPageComponent } from './challenge-rubric-page.component';

describe('ChallengeRubricPageComponent', () => {
  const request: AssistantTokenCapsRequest = {
    socraticTutorMaxTokens: null,
    assistedMaxTokens: 40000,
    agentMaxTokens: null,
  };
  const caps = { set: vi.fn(), reload: vi.fn(), hasValue: () => false, value: () => undefined };
  const toast = { success: vi.fn(), error: vi.fn() };
  const capsService = { caps: () => caps, save: vi.fn() };

  function create(query: Record<string, string> = {}): ChallengeRubricPageComponent {
    TestBed.configureTestingModule({
      providers: [
        { provide: AssistantTokenCapsService, useValue: capsService },
        { provide: ToastService, useValue: toast },
        { provide: I18nPort, useValue: { t: (key: string) => key } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    return TestBed.runInInjectionContext(() => new ChallengeRubricPageComponent());
  }

  /** The page without its children, with a challenge id set, to exercise the caps save. */
  function createWithId(): ChallengeRubricPageComponent {
    TestBed.configureTestingModule({
      providers: [
        { provide: AssistantTokenCapsService, useValue: capsService },
        { provide: ToastService, useValue: toast },
        { provide: I18nPort, useValue: { t: (key: string) => key } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
    TestBed.overrideComponent(ChallengeRubricPageComponent, {
      set: { imports: [], template: '' },
    });
    const fixture = TestBed.createComponent(ChallengeRubricPageComponent);
    fixture.componentRef.setInput('challengeId', 'c-1');
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    vi.clearAllMocks();
  });

  it('returns to the page that opened the node editor', () => {
    const page = create({ returnUrl: '/o/tup/roadmap/teacher/course/c-1/map' });

    expect(page.backLink()).toBe('/o/tup/roadmap/teacher/course/c-1/map');
  });

  it('falls back to the courses list without a return URL', () => {
    const page = create();

    expect(page.backLink()).toEqual(['/courses']);
  });

  it('allows leaving while the rubric has no unsaved work', () => {
    const page = create();

    expect(page.canLeave('/courses')).toBe(true);
    expect(page.leaveOpen()).toBe(false);
  });

  it('saves the assistant caps of the challenge and shows the stored ones', () => {
    const stored = { challengeId: 'c-1', ...request, updatedAt: null };
    capsService.save.mockReturnValue(of(stored));
    const page = createWithId();

    page.saveCaps(request);

    expect(capsService.save).toHaveBeenCalledWith('c-1', request);
    expect(caps.set).toHaveBeenCalledWith(stored);
    expect(toast.success).toHaveBeenCalledWith('assistantTokenCaps.saved');
    expect(page.capsSaving()).toBe(false);
  });

  it.each([
    [403, 'assistantTokenCaps.errors.forbidden'],
    [404, 'assistantTokenCaps.errors.notFound'],
    [500, 'assistantTokenCaps.errors.save'],
  ])('explains a %i when saving the caps', (status, key) => {
    capsService.save.mockReturnValue(
      throwError(() => new AssistantTokenCapsWriteError(status, 'rejected')),
    );
    const page = createWithId();

    page.saveCaps(request);

    expect(toast.error).toHaveBeenCalledWith(key);
    expect(page.capsSaving()).toBe(false);
  });
});
