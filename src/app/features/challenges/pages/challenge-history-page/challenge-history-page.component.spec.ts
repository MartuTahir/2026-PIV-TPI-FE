import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CHALLENGES_ROUTES } from '../../challenges.routes';
import { ChallengeHistoryPageComponent } from './challenge-history-page.component';

const endpoint = '/api/engine-challenge/challenges';
const challenge = {
  id: 'challenge-a',
  title: 'Recursión',
  type: 'PRACTICAL',
  current_version: 2,
};
const version = {
  id: 'version-2',
  version_number: 2,
  title: 'Recursión',
  description: 'Descripción real',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 3,
  approval_threshold: 70,
  changed_fields: ['APPROVAL_THRESHOLD'],
  created_by: 'author-001',
  created_at: '2026-09-30T12:00:00',
};

describe('Challenge history route isolation', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'challenges', children: CHALLENGES_ROUTES }],
          withComponentInputBinding(),
        ),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: { isAuthenticated: (): boolean => true, hasAnyRole: (): boolean => true },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      harness.fixture.destroy();
      TestBed.resetTestingModule();
    }
  });

  async function navigate(id: string): Promise<ChallengeHistoryPageComponent> {
    const page = await harness.navigateByUrl(
      `/challenges/${id}/versions`,
      ChallengeHistoryPageComponent,
    );
    TestBed.tick();
    http.match(endpoint).forEach(request => request.flush({ content: [] }));
    return page;
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('reuses the routed component but never shows A rows or detail while B is loading', async () => {
    const pageA = await navigate('challenge-a');
    http.expectOne(endpoint + '/challenge-a').flush(challenge);
    http.expectOne(endpoint + '/challenge-a/versiones').flush([version]);
    await settle();
    pageA.openDetail(version.id);

    const pageB = await navigate('challenge-b');
    expect(pageB).toBe(pageA);
    expect(pageB.challengeId()).toBe('challenge-b');
    expect(pageB.rows()).toEqual([]);
    expect(pageB.selectedVersion()).toBeUndefined();
    expect(harness.routeNativeElement?.querySelector('table')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.version-detail')).toBeNull();

    http
      .expectOne(endpoint + '/challenge-b/versiones')
      .flush([{ ...version, id: 'b-7', version_number: 7, title: 'Challenge B' }]);
    TestBed.tick();
    expect(pageB.isLoading()).toBe(true);
    expect(pageB.rows()).toEqual([]);
    http.expectOne(endpoint + '/challenge-b').flush({
      ...challenge,
      id: 'challenge-b',
      title: 'Challenge B',
      current_version: 7,
    });
    await settle();
    expect(pageB.rows().map(row => row.id)).toEqual(['b-7']);
    expect(pageB.rows()[0].current).toBe(true);
    expect(harness.routeNativeElement?.textContent).not.toContain(challenge.title);

    await navigate('missing');
    http.expectOne(endpoint + '/missing').flush({}, { status: 404, statusText: 'Not Found' });
    http
      .expectOne(endpoint + '/missing/versiones')
      .flush({}, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(pageB.challenge()).toBeUndefined();
    expect(pageB.rows()).toEqual([]);
    expect(harness.routeNativeElement?.textContent).toContain('No pudimos cargar');
    expect(harness.routeNativeElement?.textContent).not.toContain('Challenge B');
    expect(harness.routeNativeElement?.textContent).not.toContain('Fibonacci');
    expect(harness.routeNativeElement?.querySelector('table')).toBeNull();
  });

  it('cancels in-flight A requests and refetches A when returning from B', async () => {
    await navigate('challenge-a');
    const pendingChallengeA = http.expectOne(endpoint + '/challenge-a');
    const pendingVersionsA = http.expectOne(endpoint + '/challenge-a/versiones');
    const page = await navigate('challenge-b');
    expect(pendingChallengeA.cancelled).toBe(true);
    expect(pendingVersionsA.cancelled).toBe(true);
    http.expectOne(endpoint + '/challenge-b').flush({ ...challenge, id: 'challenge-b' });
    http.expectOne(endpoint + '/challenge-b/versiones').flush([]);
    await settle();
    expect(page.rows()).toEqual([]);

    await navigate('challenge-a');
    http.expectOne(endpoint + '/challenge-a').flush(challenge);
    http.expectOne(endpoint + '/challenge-a/versiones').flush([version]);
    await settle();
    expect(page.rows().map(row => row.id)).toEqual([version.id]);
  });
});

describe('ChallengeHistoryPageComponent', () => {
  let fixture: ComponentFixture<ChallengeHistoryPageComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeHistoryPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ChallengeHistoryPageComponent);
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      fixture.destroy();
      TestBed.resetTestingModule();
    }
  });

  function start(id: string | undefined = 'challenge-a'): void {
    fixture.componentRef.setInput('challengeId', id);
    fixture.detectChanges();
    TestBed.tick();
    http.match(endpoint).forEach(request => request.flush({ content: [] }));
  }

  async function resolve(versions: unknown[] = [version]): Promise<void> {
    http.expectOne(endpoint + '/challenge-a').flush(challenge);
    http.expectOne(endpoint + '/challenge-a/versiones').flush(versions);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads the real endpoints and maps snake_case data without fabricated authors or summaries', async () => {
    start();
    expect(fixture.componentInstance.isLoading()).toBe(true);
    expect(element.querySelector('generic-spinner')).not.toBeNull();
    await resolve([
      { ...version, id: 'version-1', version_number: 1, changed_fields: [] },
      version,
    ]);
    const rows = fixture.componentInstance.rows();
    expect(rows.map(row => row.version)).toEqual(['v2', 'v1']);
    expect(rows[0].current).toBe(true);
    expect(rows[0].author).toBe('author-001');
    expect(rows[0].summary).toBe('Se modificaron: umbral de aprobación.');
    expect(rows[1].current).toBe(false);
    expect(element.textContent).toContain('Práctico');
    expect(element.textContent).not.toContain('Ana Torres');
  });

  it('keeps the selected version definition available through View details', async () => {
    start();
    await resolve();
    element.querySelector<HTMLButtonElement>('button[aria-label="Ver detalle de v2"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.version-detail')?.textContent).toContain('Descripción real');
    expect(element.querySelector('.version-detail')?.textContent).toContain('70%');
    fixture.componentInstance.selectedId.set(undefined);
    fixture.detectChanges();
    expect(element.querySelector('.version-detail')).toBeNull();
  });

  it('clears selection and requests fresh data when the route identifier changes', async () => {
    start();
    await resolve();
    fixture.componentInstance.openDetail('version-2');
    fixture.componentRef.setInput('challengeId', 'challenge-b');
    fixture.detectChanges();
    TestBed.tick();
    expect(fixture.componentInstance.selectedVersion()).toBeUndefined();
    http.expectOne(endpoint + '/challenge-b').flush({
      ...challenge,
      id: 'challenge-b',
      title: 'Árboles',
      type: 'THEORETICAL',
      current_version: 1,
    });
    http
      .expectOne(endpoint + '/challenge-b/versiones')
      .flush([{ ...version, id: 'b-1', version_number: 1, title: 'Árboles' }]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.rows().map(row => row.id)).toEqual(['b-1']);
    expect(element.textContent).toContain('Teórico');
    expect(element.textContent).not.toContain('Recursión');
  });

  it('shows an empty state without mock versions', async () => {
    start();
    await resolve([]);
    expect(element.textContent).toContain('Sin versiones registradas');
    expect(element.querySelector('table')).toBeNull();
  });

  it('shows errors for invalid ids and retries the same endpoints without a Fibonacci fallback', async () => {
    start('invalid');
    http.expectOne(endpoint + '/invalid').flush({}, { status: 404, statusText: 'Not Found' });
    http
      .expectOne(endpoint + '/invalid/versiones')
      .flush({}, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.textContent).toContain('No pudimos cargar');
    expect(fixture.componentInstance.rows()).toEqual([]);
    fixture.componentInstance.retry();
    TestBed.tick();
    http.expectOne(endpoint + '/invalid').flush({ ...challenge, id: 'invalid' });
    http.expectOne(endpoint + '/invalid/versiones').flush([version]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.rows().length).toBe(1);
  });

  it('requests no challenge or versions when no id is bound', () => {
    start('');
    expect(element.textContent).toContain('Seleccioná un desafío');
    http.expectNone(request => request.url.includes('/versiones'));
  });

  it('keeps the contextual catalog URL separate from the general catalog', async () => {
    start();
    await resolve();
    const router = TestBed.inject(Router);
    const parsed = router.parseUrl(fixture.componentInstance.backHref());
    expect(parsed.queryParams['challenge']).toBe('challenge-a');
    expect(parsed.root.children['primary'].segments.map(segment => segment.path)).toEqual([
      'challenges',
    ]);
  });
});
