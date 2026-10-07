import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { CHALLENGES_ROUTES } from '../../challenges.routes';
import { Challenge } from '../../types/challenge-response';
import { ChallengeLibraryPageComponent } from './challenge-library-page.component';

/** Test-only server fixture; application source never falls back to these values. */
const challenge: Challenge = {
  id: 'sample-1',
  authorId: 'teacher-id',
  type: 'PRACTICAL',
  status: 'PUBLISHED',
  incomplete: false,
  currentVersion: 2,
  title: 'Recursion',
  description: 'Use recursion safely.',
  difficulty: 'BASIC',
  mandatory: false,
  retries: 0,
  approvalThreshold: 70,
  createdAt: '2026-10-01',
};

describe('ChallengeLibraryPageComponent', () => {
  let fixture: ComponentFixture<ChallengeLibraryPageComponent>;
  let component: ChallengeLibraryPageComponent;
  let http: HttpTestingController;
  let root: HTMLElement;
  const endpoint = '/api/engine-challenge/challenges';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeLibraryPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeLibraryPageComponent);
    component = fixture.componentInstance;
    root = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    // Existing ChallengesService owns a catalog resource as well; it is not library data.
    http
      .match(request => request.url === endpoint && !request.params.has('status'))
      .forEach(request =>
        request.flush({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }),
      );
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  function request(page = 0): TestRequest {
    return http.expectOne(
      req =>
        req.url === endpoint &&
        req.params.get('status') === 'PUBLISHED' &&
        req.params.get('page') === String(page),
    );
  }

  async function respond(content = [challenge], page = 0, total = content.length): Promise<void> {
    request(page).flush({
      content,
      page,
      size: 8,
      totalElements: total,
      totalPages: Math.ceil(total / 8),
    });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads published challenges with real server pagination and size eight', async () => {
    const req = request();
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('size')).toBe('8');
    req.flush({ content: [challenge], page: 0, size: 8, total_elements: 17, total_pages: 3 });
    await fixture.whenStable();
    expect(component.snapshot()?.totalElements).toBe(17);
    expect(component.snapshot()?.totalPages).toBe(3);
  });

  it('shows a loading state without stale rows', async () => {
    expect(component.resource.isLoading()).toBe(true);
    expect(root.querySelector('generic-spinner')).not.toBeNull();
    expect(root.querySelector('generic-table')).toBeNull();
    await respond();
  });

  it('requests the next server page and clears the page-only filter', async () => {
    await respond([challenge], 0, 17);
    component.query.set('rec');
    component.changePage(1);
    fixture.detectChanges();
    expect(component.query()).toBe('');
    expect(component.snapshot()).toBeUndefined();
    await respond([{ ...challenge, id: 'second', title: 'Second page' }], 1, 17);
    expect(component.rows()[0].title).toBe('Second page');
  });

  it('rejects invalid page indexes without making requests', async () => {
    await respond();
    for (const page of [-1, 0.5, 1, Number.NaN]) component.changePage(page);
    fixture.detectChanges();
    expect(component.page()).toBe(0);
    http.expectNone(req => req.url === endpoint);
  });

  it('filters only current-page titles, without modifying server totals', async () => {
    await respond([challenge], 0, 17);
    component.query.set(' RECUR ');
    fixture.detectChanges();
    expect(component.rows()).toHaveLength(1);
    expect(component.snapshot()?.totalElements).toBe(17);
    expect(root.textContent).toContain('El filtro solo se aplica a esta página');
    http.expectNone(req => req.url === endpoint);
  });

  it('keeps the server pager when no current-page titles match', async () => {
    await respond([challenge], 0, 17);
    component.query.set('missing');
    fixture.detectChanges();
    expect(root.textContent).toContain('No hay coincidencias en esta página');
    expect(root.querySelector('generic-pagination')).not.toBeNull();
  });

  it('shows the empty state for an empty server response', async () => {
    await respond([]);
    expect(root.textContent).toContain('No hay desafíos publicados');
    expect(root.querySelector('generic-pagination')).toBeNull();
  });

  it('offers first-page recovery when a previously populated page becomes empty', async () => {
    await respond([challenge], 0, 17);
    component.changePage(2);
    fixture.detectChanges();
    await respond([], 2, 8);
    expect(root.textContent).toContain('Volver a la primera página');
  });

  it('shows API errors and retries without fixture fallback', async () => {
    request().flush({}, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.rows()).toEqual([]);
    expect(root.textContent).toContain('No pudimos obtener');
    component.resource.reload();
    fixture.detectChanges();
    await respond();
    expect(component.rows()).toHaveLength(1);
  });

  it('explains forbidden responses', async () => {
    request().flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('No tenés permiso');
  });

  it('does not invent names, topics or clone counts', async () => {
    await respond();
    const text = root.textContent ?? '';
    expect(text.match(/No disponible/g)).toHaveLength(3);
    expect(text).not.toContain('teacher-id');
  });

  it('keeps cloning disabled with an explanation and no write request', async () => {
    await respond();
    const button = root.querySelector<HTMLButtonElement>(
      'button[aria-label="Clonar — clonación próximamente"]',
    )!;
    expect(button.disabled).toBe(true);
    expect(root.textContent).toContain('Clonación próximamente');
    button.click();
    fixture.detectChanges();
    http.expectNone(() => true);
  });

  it('previews the list snapshot without fetching an incompatible detail endpoint', async () => {
    await respond();
    component.openPreview(component.rows()[0]);
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain(challenge.title);
    expect(dialog.textContent).toContain(challenge.description);
    expect(dialog.textContent).toContain('No incluye el material completo');
    http.expectNone(() => true);
  });

  it('renders descriptions as text instead of executing HTML', async () => {
    await respond([{ ...challenge, description: '<img src=x onerror=alert(1)>' }]);
    component.openPreview(component.rows()[0]);
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('closes the preview with Escape', async () => {
    await respond();
    component.openPreview(challenge);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.selected()).toBeNull();
  });

  it('retains Theoretical and Practical labels', async () => {
    await respond([challenge, { ...challenge, id: 'theory', type: 'THEORETICAL' }]);
    expect(root.textContent).toContain('Práctico');
    expect(root.textContent).toContain('Teórico');
    expect(root.textContent).not.toContain('Cuestionario');
  });

  it('returns to the catalog without changing its implementation', async () => {
    await respond();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.backToCatalog();
    expect(navigate).toHaveBeenCalledWith(['/challenges']);
  });

  it('registers a guarded lazy route before the challenge-id matcher', async () => {
    await respond();
    const index = CHALLENGES_ROUTES.findIndex(route => route.path === 'library');
    const route = CHALLENGES_ROUTES[index];
    expect(index).toBeLessThan(CHALLENGES_ROUTES.findIndex(item => item.path === ':challengeId'));
    expect(route.canMatch).toHaveLength(1);
    expect(route.loadComponent).toBeDefined();
    expect(typeof route.title).toBe('function');
  });
});
