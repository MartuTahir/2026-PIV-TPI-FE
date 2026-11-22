import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';

import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nPort } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  AssistantTokenCaps,
  AssistantTokenCapsRequest,
} from '../../data-access/assistant-token-caps.models';
import {
  AssistantTokenCapsService,
  AssistantTokenCapsWriteError,
} from '../../data-access/assistant-token-caps.service';
import { AssistantTokenCapsSectionComponent } from '../../ui/assistant-token-caps-section/assistant-token-caps-section.component';

import { ChallengeRubricPageComponent } from './challenge-rubric-page.component';

interface SectionInternals {
  change(level: string, value: string): void;
}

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

  /** The page with its real caps section, so a draft reaches the leave guard. */
  function createWithSection() {
    const stored = signal<AssistantTokenCaps | undefined>({
      challengeId: 'c-1',
      ...request,
      updatedAt: null,
    });
    const capsResource = {
      set: (value: AssistantTokenCaps) => stored.set(value),
      reload: vi.fn(),
      hasValue: () => stored() !== undefined,
      value: () => stored(),
    };
    const service = { caps: () => capsResource, save: vi.fn() };
    const router = { navigateByUrl: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: AssistantTokenCapsService, useValue: service },
        { provide: ToastService, useValue: toast },
        { provide: I18nPort, useValue: { t: (key: string) => key } },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
    TestBed.overrideComponent(ChallengeRubricPageComponent, {
      set: {
        imports: [AssistantTokenCapsSectionComponent],
        template: `
          <app-assistant-token-caps-section
            [caps]="storedCaps()"
            [saving]="capsSaving()"
            (saveCaps)="saveCaps($event)"
          />
        `,
      },
    });
    const fixture = TestBed.createComponent(ChallengeRubricPageComponent);
    fixture.componentRef.setInput('challengeId', 'c-1');
    fixture.detectChanges();
    const section = fixture.debugElement.query(By.directive(AssistantTokenCapsSectionComponent))
      .componentInstance as AssistantTokenCapsSectionComponent & SectionInternals;
    return { fixture, page: fixture.componentInstance, section, service };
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

  it('holds back the navigation and warns the browser while a cap is unsaved', () => {
    const { fixture, page, section } = createWithSection();

    section.change('agent', '150000');
    fixture.detectChanges();

    expect(page.hasUnsavedChanges()).toBe(true);
    expect(page.canLeave('/courses')).toBe(false);
    expect(page.leaveOpen()).toBe(true);

    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it('holds back the navigation while a cap save is in flight', () => {
    const { fixture, page } = createWithSection();

    page.capsSaving.set(true);
    fixture.detectChanges();

    expect(page.canLeave('/courses')).toBe(false);
    expect(page.leaveOpen()).toBe(true);
  });

  it('lets the person leave once the caps are saved', () => {
    const { fixture, page, section, service } = createWithSection();
    section.change('agent', '150000');
    fixture.detectChanges();
    const saved: AssistantTokenCaps = {
      challengeId: 'c-1',
      ...request,
      agentMaxTokens: 150000,
      updatedAt: '2026-11-13T10:00:00Z',
    };
    service.save.mockReturnValue(of(saved));

    page.saveCaps({ ...request, agentMaxTokens: 150000 });
    fixture.detectChanges();

    expect(page.capsSaving()).toBe(false);
    expect(section.dirty()).toBe(false);
    expect(page.hasUnsavedChanges()).toBe(false);
    expect(page.canLeave('/courses')).toBe(true);
    expect(page.leaveOpen()).toBe(false);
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
