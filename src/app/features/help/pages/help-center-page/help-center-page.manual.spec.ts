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

  it('lists the chapters of the manual with the audience and version badges', async () => {
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/help/features')).flush(INDEX);
    await settle();
    expect(host().textContent).toContain('Manual de administradores');
    expect(host().textContent).toContain('Versión 3');
    expect(host().textContent).toContain('Revisar las alertas');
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
