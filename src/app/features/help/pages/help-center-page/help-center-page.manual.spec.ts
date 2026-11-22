import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { HelpFeatureDetail, HelpFeatureIndex } from '../../data-access/help-manual.models';
import { HELP_FROM_MANUAL } from '../../data-access/help-source.config';
import { HelpCenterPageComponent } from './help-center-page.component';

const INDEX: HelpFeatureIndex = {
  manual: { audience: 'ADMIN', version: 3, activatedAt: '2026-11-08T14:02:11Z' },
  groups: [
    {
      number: 12,
      title: 'Monitoreo',
      features: [{ number: '12.3', title: 'Revisar las alertas', purpose: 'Lista las alertas.' }],
    },
  ],
};

const DETAIL: HelpFeatureDetail = {
  number: '12.3',
  title: 'Revisar las alertas',
  purpose: 'Lista las alertas.',
  group: { number: 12, title: 'Monitoreo' },
  manual: INDEX.manual!,
  location: ['Menú lateral', 'Monitoreo'],
  route: '/admin/alerts',
  blocks: [
    {
      type: 'LOGICA',
      label: '',
      page: 4,
      items: [{ label: 'Previas', text: 'Rol.', children: [] }],
    },
  ],
  references: [],
};

describe('HelpCenterPageComponent reading the manual', () => {
  let fixture: ComponentFixture<HelpCenterPageComponent>;
  let http: HttpTestingController;
  const params = new BehaviorSubject(convertToParamMap({}));
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    params.next(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [HelpCenterPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: HELP_FROM_MANUAL, useValue: true },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: params, snapshot: { queryParamMap: params.value } },
        },
        { provide: PermissionsService, useValue: { can: (): boolean => false } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HelpCenterPageComponent);
  });

  it('lists the chapters of the manual without audience or version badges', async () => {
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/help/features')).flush(INDEX);
    await settle();
    expect(host().querySelector('generic-badge')).toBeNull();
    expect(host().textContent).toContain('Revisar las alertas');
  });

  it('keeps a chapter closed during a search until the search changes', async () => {
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/help/features')).flush(INDEX);
    await settle();
    const page = fixture.componentInstance;
    page.query.set('alertas');
    const key = page.chapters()[0].key;

    // The person closes the chapter while searching: it stays closed for that search only
    page.toggleChapter({ key, open: false });
    expect(page.openChapterKeys().has(key)).toBe(false);
    page.query.set('lista');
    expect(page.openChapterKeys().has(key)).toBe(true);
    // Clearing the search goes back to the list as the person left it, which starts closed
    page.query.set('');
    expect(page.openChapterKeys().has(key)).toBe(false);
  });

  it('starts with every chapter closed, and the single button opens and closes them all', async () => {
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/help/features')).flush(INDEX);
    await settle();
    const page = fixture.componentInstance;
    const keys = page.chapters().map(chapter => chapter.key);

    // The list reads as an index, with no chapter open
    expect(keys.length).toBeGreaterThan(0);
    expect(page.openChapterKeys().size).toBe(0);
    expect(page.allOpen()).toBe(false);

    // Opening one keeps it open, and closing it leaves the list as it started
    page.toggleChapter({ key: keys[0], open: true });
    expect(page.openChapterKeys().has(keys[0])).toBe(true);
    page.toggleChapter({ key: keys[0], open: false });
    expect(page.openChapterKeys().size).toBe(0);

    // The single button opens them all, then closes them all
    page.toggleAll();
    expect(page.openChapterKeys().size).toBe(keys.length);
    page.toggleAll();
    expect(page.openChapterKeys().size).toBe(0);
  });

  it('says there is no manual yet when the audience has none', async () => {
    fixture.detectChanges();
    http
      .expectOne(request => request.url.endsWith('/help/features'))
      .flush({ manual: null, groups: [] });
    await settle();
    expect(host().textContent).toContain('Todavía no hay un manual para tu rol');
  });

  it('opens a guide and offers its screen from the route the backend sent', async () => {
    params.next(convertToParamMap({ article: '12.3' }));
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/help/features')).flush(INDEX);
    http.expectOne(request => request.url.endsWith('/help/features/12.3')).flush(DETAIL);
    await settle();
    expect(host().querySelector('app-help-article')).not.toBeNull();
    expect(host().textContent).toContain('Abrir la pantalla');
  });

  it('hides the screen button when the backend route is not a path of the app', async () => {
    params.next(convertToParamMap({ article: '12.3' }));
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/help/features')).flush(INDEX);
    http
      .expectOne(request => request.url.endsWith('/help/features/12.3'))
      .flush({ ...DETAIL, route: 'http://evil.example', number: '99.9' });
    await settle();
    expect(host().textContent).not.toContain('Abrir la pantalla');
  });

  it('tells a missing guide on screen', async () => {
    params.next(convertToParamMap({ article: '99.9' }));
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/help/features')).flush(INDEX);
    http
      .expectOne(request => request.url.endsWith('/help/features/99.9'))
      .flush({}, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(host().textContent).toContain('No encontramos esa guía');
  });
});
