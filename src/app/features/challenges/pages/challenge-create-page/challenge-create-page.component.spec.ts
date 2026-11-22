import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';

import { BehaviorSubject, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  BreadcrumbService,
  type ParentCrumb,
} from '../../../../core/layout/breadcrumb/breadcrumb.service';

import { JAVA_LANGUAGE } from '../../practical-challenges/data-access/language-registry';
import {
  provideFakeLanguageCatalog,
  publishingOption,
} from '../../practical-challenges/data-access/language-catalog-testing';
import { provideFakeTechnologySelection } from '../../practical-challenges/data-access/technology-selection-testing';
import { ChallengesService } from '../../data-access/challenges.service';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';
import { Challenge, ChallengeVersion } from '../../types/challenge-response';
import { ChallengeCreatePageComponent } from './challenge-create-page.component';

const COHORT_ID = '550e8400-e29b-41d4-a716-446655440000';
const COURSE_RETURN_URL = '/courses/12/sections/34?tab=students#challenges';

const CHALLENGE: Challenge = {
  id: 'challenge-123',
  authorId: 'author-1',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: false,
  currentVersion: 1,
  title: 'Introducción a Algoritmos',
  description: 'Resolver ejercicios básicos',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 70,
  createdAt: '2026-09-27T00:00:00Z',
};

interface ResourceStub<T> {
  value: WritableSignal<T | undefined>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
  hasValue: () => boolean;
  reload: () => boolean;
}

function resourceStub<T>(value: T | undefined): ResourceStub<T> {
  const val = signal(value);
  return {
    value: val,
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    hasValue: () => val() !== undefined,
    reload: vi.fn(() => true),
  };
}

class ChallengesServiceStub {
  readonly catalog = resourceStub<Challenge>(undefined);
  readonly versions = resourceStub<ChallengeVersion[]>([]);

  getChallengeResource(): ResourceStub<Challenge> {
    return this.catalog;
  }

  getChallengeVersionsResource(): ResourceStub<ChallengeVersion[]> {
    return this.versions;
  }

  /** The challenge as the Engine answers it, with its single version. */
  load(challenge: Challenge): void {
    this.catalog.value.set(challenge);
    this.versions.value.set([
      { ...challenge, versionNumber: 1, changedFields: [], createdBy: challenge.authorId },
    ]);
  }
}

describe('ChallengeCreatePageComponent (read-only view)', () => {
  let component: ChallengeCreatePageComponent;
  let fixture: ComponentFixture<ChallengeCreatePageComponent>;
  let serviceStub: ChallengesServiceStub;
  const navigate = vi.fn<Router['navigate']>().mockResolvedValue(true);
  const navigateByUrl = vi.fn<Router['navigateByUrl']>().mockResolvedValue(true);

  /** Opens the view of a challenge with the query string of the entry link. */
  async function open(
    queryParams: Record<string, string> = {},
    extraProviders: Provider[] = [],
  ): Promise<void> {
    TestBed.resetTestingModule();
    serviceStub = new ChallengesServiceStub();
    navigate.mockClear();
    navigateByUrl.mockClear();
    const queryParamMap = new BehaviorSubject(convertToParamMap(queryParams));
    await TestBed.configureTestingModule({
      imports: [ChallengeCreatePageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeLanguageCatalog([JAVA_LANGUAGE], {
          options: [
            publishingOption(JAVA_LANGUAGE.code, JAVA_LANGUAGE.name, [
              'ALGORITHMS_WITH_AUTOMATIC_TESTS',
            ]),
          ],
        }),
        provideFakeAuthoringParameters(),
        { provide: ChallengesService, useValue: serviceStub },
        { provide: Router, useValue: { navigate, navigateByUrl, events: new Subject(), url: '/' } },
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ challengeId: CHALLENGE.id }),
              queryParamMap: queryParamMap.value,
              data: { readOnly: true },
            },
            queryParamMap: queryParamMap.asObservable(),
          },
        },
        ...extraProviders,
      ],
    })
      .overrideComponent(ChallengeCreatePageComponent, {
        set: { providers: [provideFakeTechnologySelection()] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(ChallengeCreatePageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  }

  /** Answers the reads the page makes on the course of the challenge. */
  function answerCohort(): void {
    const httpMock = TestBed.inject(HttpTestingController);
    for (const req of httpMock.match(r => r.url.includes('/course/course-cohorts/'))) {
      req.flush({
        id: req.request.url.split('/').pop(),
        courseBaseId: 'base-1',
        courseBaseName: 'Programming',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-11-30',
        aiEnabled: true,
      });
    }
  }

  /** Captures the factory the page binds as the parent crumb. */
  function captureParentCrumb(): { factory: () => ParentCrumb } {
    const captured = { factory: (): ParentCrumb => null };
    vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
      captured.factory = factory;
    });
    return captured;
  }

  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation((): void => {
      // jsdom does not implement window.scrollTo.
    });
  });

  afterEach(() => {
    const controller = TestBed.inject(HttpTestingController);
    // The page reads the practical challenge to learn its course; tests that do not care leave it open.
    controller
      .match(request => request.url.includes('/practical-challenge/challenges/'))
      .forEach(request => request.flush({}));
    controller
      .match(request => request.url.includes('/course/course-cohorts/'))
      .forEach(request => request.flush({}));
    controller
      .match(request => request.url.includes('/composition-capabilities'))
      .forEach(request => request.flush({ max_components: 3, capabilities: [] }));
    controller.verify({ ignoreCancelled: true });
  });

  it('shows the challenge read-only: notice, heading, both cards and no way to save', async () => {
    await open();
    serviceStub.load(CHALLENGE);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain('Ver desafío');
    expect(root.textContent).toContain('Los datos de este desafío no se pueden modificar');
    expect(root.querySelector('generic-callout[tone="info"]')?.hasAttribute('role')).toBe(false);
    expect(root.querySelector('app-challenge-definition-card')).not.toBeNull();
    expect(root.querySelector('app-challenge-rules-card')).not.toBeNull();
    expect(root.querySelector('form')?.hidden).toBe(false);
    expect(root.querySelector('footer.actions')).toBeNull();
    expect(root.querySelector('[data-testid="submit-challenge"]')).toBeNull();
    expect(root.querySelector('generic-date-field, generic-time-field')).toBeNull();
    expect(
      root.querySelector('app-challenge-definition-card .cardh app-field-help'),
    ).not.toBeNull();
    expect(root.querySelector('app-challenge-rules-card .cardh app-field-help')).not.toBeNull();
  });

  it('fills the cards with the values of the latest version', async () => {
    await open();
    serviceStub.load({ ...CHALLENGE, retries: 3, approvalThreshold: 80 });
    fixture.detectChanges();

    expect(component.title()).toBe(CHALLENGE.title);
    expect(component.retries()).toBe('3');
    expect(component.approvalThreshold()).toBe('80');
    expect(component.type()).toBe('PRACTICAL');
  });

  it('keeps the form hidden behind a skeleton until the challenge arrived', async () => {
    await open();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('form')?.hidden).toBe(true);
    expect(root.querySelector('generic-skeleton')).not.toBeNull();
  });

  it('says the load failed and retries every read from the button', async () => {
    await open();
    serviceStub.catalog.error.set(new Error('boom'));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('No pudimos cargar');
    root.querySelector<HTMLElement>('generic-empty-state generic-button')?.click();

    expect(serviceStub.catalog.reload).toHaveBeenCalled();
    expect(serviceStub.versions.reload).toHaveBeenCalled();
  });

  it('shows nothing of a challenge dado de baja, only that it is gone', async () => {
    await open();
    serviceStub.load({ ...CHALLENGE, status: 'ARCHIVED' });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Este desafío fue dado de baja');
    expect(root.querySelector('form')?.hidden).toBe(true);
  });

  it('goes back to the course home when the entry carried no return path', async () => {
    await open({ origin: 'course', courseCohortId: COHORT_ID });
    serviceStub.load(CHALLENGE);
    fixture.detectChanges();

    const back = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.btn-cancel');
    expect(back?.textContent).toContain('Volver al curso');
    back?.click();

    expect(navigateByUrl).toHaveBeenCalledWith(`/courses/${COHORT_ID}/general`);
  });

  it('goes back to the return URL of the entry link', async () => {
    await open({ origin: 'course', courseCohortId: COHORT_ID, returnUrl: COURSE_RETURN_URL });
    serviceStub.load(CHALLENGE);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.btn-cancel')?.click();

    expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL);
  });

  it('falls back to the courses when the entry carried nothing, and when its return URL is unsafe', async () => {
    await open();
    component.goBack();
    expect(navigateByUrl).toHaveBeenLastCalledWith('/courses');

    await open({ returnUrl: 'https://evil.example/login' });
    component.goBack();
    expect(navigateByUrl).toHaveBeenLastCalledWith('/courses');
  });

  it('opened from a roadmap node, its button names the node and goes back to it', async () => {
    await open({
      origin: 'course',
      courseCohortId: COHORT_ID,
      nodeUnitId: 'unit-7',
      returnUrl: COURSE_RETURN_URL,
    });
    serviceStub.load(CHALLENGE);
    fixture.detectChanges();

    const back = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.btn-cancel');
    expect(back?.textContent?.trim()).toBe('Volver al nodo');
    back?.click();

    expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL);
  });

  describe('parent breadcrumb', () => {
    it('binds the course when opened from a course', async () => {
      const crumb = captureParentCrumb();
      await open({ origin: 'course', courseCohortId: COHORT_ID, returnUrl: COURSE_RETURN_URL });
      answerCohort();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(crumb.factory()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programming', path: COURSE_RETURN_URL },
      ]);
    });

    it('defaults the path to /courses/:id/general when returnUrl is absent', async () => {
      const crumb = captureParentCrumb();
      await open({ origin: 'course', courseCohortId: COHORT_ID });
      answerCohort();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(crumb.factory()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programming', path: `/courses/${COHORT_ID}/general` },
      ]);
    });

    it('keeps the default crumb while the course loads', async () => {
      const crumb = captureParentCrumb();
      await open({ origin: 'course', courseCohortId: COHORT_ID, returnUrl: COURSE_RETURN_URL });

      expect(crumb.factory()).toBeNull();
      answerCohort();
    });

    it('names the course crumb "Curso" when loading the cohort fails', async () => {
      const crumb = captureParentCrumb();
      await open({ origin: 'course', courseCohortId: COHORT_ID, returnUrl: COURSE_RETURN_URL });
      const httpMock = TestBed.inject(HttpTestingController);
      for (const req of httpMock.match(r => r.url.includes('/course/course-cohorts/'))) {
        req.error(new ProgressEvent('Network error'), { status: 500, statusText: 'Server Error' });
      }
      fixture.detectChanges();
      await fixture.whenStable();

      expect(crumb.factory()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Curso', path: COURSE_RETURN_URL },
      ]);
    });

    it('binds nothing without a course origin', async () => {
      const crumb = captureParentCrumb();
      await open();

      expect(crumb.factory()).toBeNull();
    });
  });

  describe('AI of the challenge', () => {
    it('hides the AI block when the roadmap node does not use AI', async () => {
      await open({ origin: 'course', courseCohortId: COHORT_ID, usesAi: 'false' });
      answerCohort();
      serviceStub.load(CHALLENGE);
      fixture.detectChanges();

      expect(component.aiHidden()).toBe(true);
    });

    it('hides the AI block of a theoretical challenge', async () => {
      await open({ origin: 'course', courseCohortId: COHORT_ID, usesAi: 'true' });
      answerCohort();
      serviceStub.load({ ...CHALLENGE, type: 'THEORETICAL' });
      fixture.detectChanges();

      expect(component.aiHidden()).toBe(true);
    });

    it('reads the course of a practical challenge when the URL carries none, never of a theoretical one', async () => {
      await open();
      serviceStub.load(CHALLENGE);
      fixture.detectChanges();
      TestBed.flushEffects();
      await new Promise(resolve => setTimeout(resolve));
      const httpMock = TestBed.inject(HttpTestingController);
      httpMock
        .match(r => r.url.includes('/practical-challenge/challenges/'))
        .forEach(request => request.flush({ courseCohortId: COHORT_ID, type: 'ALGORITHMS' }));
      await new Promise(resolve => setTimeout(resolve));
      TestBed.flushEffects();
      fixture.detectChanges();
      expect(component.aiCohortId()).toBe(COHORT_ID);
      answerCohort();

      await open();
      serviceStub.load({ ...CHALLENGE, type: 'THEORETICAL' });
      fixture.detectChanges();
      TestBed.flushEffects();
      await new Promise(resolve => setTimeout(resolve));
      expect(
        TestBed.inject(HttpTestingController).match(r =>
          r.url.includes('/practical-challenge/challenges/'),
        ),
      ).toHaveLength(0);
    });
  });
});
