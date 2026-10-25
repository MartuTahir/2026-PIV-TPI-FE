import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';

import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TeachingOptionsService } from '../../../data-access/teaching-options.service';
import { provideFakeLanguageCatalog } from '../../data-access/language-catalog-testing';
import { DRAFT_STORAGE, MemoryDraftStorage } from '../../data-access/workspace-draft.store';
import { ChallengeContentPageComponent } from './challenge-content-page.component';

describe('SQL setup HTTP lifecycle', () => {
  const ID = 'b90bf3db-a786-42e8-ac0e-d23c8c0a3881';
  const NEXT_ID = 'b90bf3db-a786-42e8-ac0e-d23c8c0a3882';
  const endpoint = (id: string): string => '/api/practical-challenge/challenges/' + id;
  const engine = (id: string): string => '/api/engine-challenge/challenges/' + id;
  let fixture: ComponentFixture<ChallengeContentPageComponent>;
  let http: HttpTestingController;

  const tick = async (): Promise<void> => {
    fixture.detectChanges();
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
  };

  beforeEach(() => {
    const queryParamMap = convertToParamMap({
      origin: 'course',
      courseCohortId: 'cohort-1',
      sectionId: 'section-1',
    });
    TestBed.configureTestingModule({
      imports: [ChallengeContentPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        provideFakeLanguageCatalog(),
        { provide: DRAFT_STORAGE, useFactory: (): MemoryDraftStorage => new MemoryDraftStorage() },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap }, queryParamMap: of(queryParamMap) },
        },
        {
          provide: TeachingOptionsService,
          useValue: {
            enabled: signal(false),
            options: signal({ courses: [], cohorts: [] }),
            loading: signal(false),
            error: signal(undefined),
            load: vi.fn(),
            reload: vi.fn(),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(ChallengeContentPageComponent);
    fixture.componentRef.setInput('challengeId', ID);
  });

  afterEach(async () => {
    fixture.destroy();
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
    http.verify();
  });

  const respondSql = async (): Promise<void> => {
    await tick();
    http.expectOne(endpoint(ID)).flush({
      id: ID,
      title: 'SQL example',
      statement: 'Select the rows',
      type: 'SQL_QUERY',
      language: 'SQL',
      provisioningStatus: 'READY',
    });
    http.expectOne(endpoint(ID) + '/template/files').flush([]);
    await tick();
    http.expectOne(endpoint(ID) + '/content/status').flush({ complete: false, missing: [] });
    await tick();
  };

  /** The SQL setup edits the name, which the engine keeps: it reads the definition once. */
  const respondEngine = async (): Promise<void> => {
    await tick();
    http.expectOne(engine(ID)).flush({ id: ID, status: 'DRAFT', currentVersion: 1 });
    http.expectOne(engine(ID) + '/versiones').flush([
      {
        id: 'version-1',
        versionNumber: 1,
        title: 'SQL example',
        description: null,
        difficulty: 'BASIC',
        mandatory: false,
        retries: 1,
        approvalThreshold: 60,
        changedFields: [],
        createdBy: 'professor-1',
        createdAt: '2026-10-01T00:00:00',
      },
    ]);
    http.expectOne(engine(ID) + '/opening').flush({ opensAt: null });
    await tick();
  };

  it('loads detail, files and readiness once and renders SQL without navigating or polling Git', async () => {
    await respondSql();
    await respondEngine();
    for (let index = 0; index < 20; index++) await tick();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-sql-setup-wizard'),
    ).not.toBeNull();
    expect(fixture.componentInstance.pageLoading()).toBe(false);
    expect(fixture.componentInstance.repositoryPending()).toBe(false);
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
    http.expectNone(() => true);
  });

  it('leaves loading and renders recovery when the detail fails instead of offering course setup', async () => {
    await tick();
    http.expectOne(endpoint(ID)).flush({}, { status: 503, statusText: 'Unavailable' });
    http.expectOne(endpoint(ID) + '/template/files').flush([], {
      status: 503,
      statusText: 'Unavailable',
    });
    await tick();

    expect(fixture.componentInstance.pageLoading()).toBe(false);
    expect(fixture.componentInstance.needsCourse()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Reintentar');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-callout')).not.toBeNull();
    http.expectNone(() => true);
  });

  it('leaves SQL loading when the files fail and retries only on an explicit reload', async () => {
    await tick();
    http.expectOne(endpoint(ID)).flush({
      id: ID,
      title: 'SQL example',
      statement: 'Select rows',
      type: 'SQL_QUERY',
      language: 'SQL',
    });
    http.expectOne(endpoint(ID) + '/template/files').flush(
      {},
      {
        status: 500,
        statusText: 'Failed',
      },
    );
    await tick();
    http.expectOne(endpoint(ID) + '/content/status').flush({ complete: false, missing: [] });
    await respondEngine();

    expect(fixture.componentInstance.pageLoading()).toBe(false);
    expect(fixture.componentInstance.loadFailed()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Reintentar');
    http.expectNone(() => true);
    fixture.componentInstance.service.reload();
    await tick();
    expect(http.match(() => true).length).toBeGreaterThan(0);
  });

  it('cancels pending detail and file requests on ID change and on destruction', async () => {
    await tick();
    const previousDetail = http.expectOne(endpoint(ID));
    const previousFiles = http.expectOne(endpoint(ID) + '/template/files');

    fixture.componentRef.setInput('challengeId', NEXT_ID);
    await tick();
    expect(previousDetail.cancelled).toBe(true);
    expect(previousFiles.cancelled).toBe(true);

    const nextDetail = http.expectOne(endpoint(NEXT_ID));
    const nextFiles = http.expectOne(endpoint(NEXT_ID) + '/template/files');
    fixture.destroy();
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
    expect(nextDetail.cancelled).toBe(true);
    expect(nextFiles.cancelled).toBe(true);
    http.expectNone(request => request.url.includes('provisioning'));
  });
});
