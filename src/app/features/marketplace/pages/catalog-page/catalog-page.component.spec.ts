import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../../core/models/problem-details.model';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { CatalogPageComponent, catalogErrorMessage } from './catalog-page.component';

/** Builds the ApiError that authInterceptor throws for a problem+json response. */
function apiError(slug: string, status: number, detail = 'detail'): ApiError {
  const problem: ProblemDetails = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: 'Error',
    status,
    detail,
    instance: '/api/market/courses/COURSE_PROG4_2026/catalog',
    requestId: 'request-1',
  };
  return new ApiError(problem, problemTypeSlug(problem));
}

const OFFER: MarketplaceOffer = {
  id: 1,
  courseId: 'COURSE_PROG4_2026',
  templateId: 'tpl-shield-base',
  itemType: 'SHIELD',
  name: 'Escudo protector',
  coinPrice: 350,
  limitedStock: true,
  availableStock: 4,
  active: true,
  status: 'ACTIVE',
};

describe('catalogErrorMessage', () => {
  it('explains a role that cannot open the student storefront', () => {
    expect(catalogErrorMessage(apiError('access-denied', 403))).toContain(
      'Tu rol no tiene acceso a la vitrina de alumnos',
    );
  });

  it('asks to try later when Mercado is unavailable', () => {
    expect(catalogErrorMessage(apiError('service-unavailable', 503))).toBe(
      'Mercado no está disponible en este momento. Probá más tarde.',
    );
  });

  it('uses a safe fallback for unknown failures', () => {
    expect(catalogErrorMessage(new Error('network'))).toBe(
      'No pudimos abrir la vitrina. Volvé a intentarlo.',
    );
  });
});

describe('CatalogPageComponent with Enrollment Checks (US-1036 · Task #1041)', () => {
  let fixture: ComponentFixture<CatalogPageComponent>;
  let component: CatalogPageComponent;

  const mockValue = signal<MarketplaceOffer[] | undefined>(undefined);
  const mockIsLoading = signal(false);
  const mockError = signal<unknown>(undefined);
  const reloadSpy = vi.fn();

  const fakeResource = {
    value: mockValue.asReadonly(),
    isLoading: mockIsLoading.asReadonly(),
    error: mockError.asReadonly(),
    reload: reloadSpy,
  };

  const fakeMarketplaceService = {
    catalog: (): typeof fakeResource => fakeResource,
  };

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    mockValue.set(undefined);
    mockIsLoading.set(false);
    mockError.set(undefined);
    reloadSpy.mockReset();

    await TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: MarketplaceService,
          useValue: fakeMarketplaceService,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
  });

  it('should display offers when query succeeds and student is enrolled (CA1)', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    expect(element().querySelectorAll('app-offer-card')).toHaveLength(1);
    expect(element().textContent).toContain('Escudo protector');
    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
  });

  it('should display the "no estás cursando esta materia" notice when receiving 403 Forbidden (CA2)', () => {
    const error = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
      error: {
        type: 'https://tpi.utn.frc/errors/student-not-enrolled',
        title: 'Forbidden',
        status: 403,
        detail: "El alumno con id 'usr-1' no está matriculado en el curso 'COURSE_PROG4'.",
      },
    });

    mockError.set(error);
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');
    expect(noticeEl?.textContent).toContain(
      'El mercado está reservado exclusivamente para estudiantes matriculados en este curso',
    );
  });

  it('should display the not-enrolled notice for the ApiError thrown by authInterceptor (CA2)', () => {
    mockError.set(apiError('student-not-enrolled', 403));
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');
  });

  it('should display the "no se pudo verificar tu matrícula" notice with retry on 503 timeout (CA3)', () => {
    mockError.set(apiError('course-service-unavailable', 503));
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No se pudo verificar tu matrícula');
    expect(noticeEl?.textContent).toContain('El servicio de Cursos no respondió a tiempo');

    const retryBtn = (noticeEl?.querySelector('.notice-actions generic-button button') ??
      noticeEl?.querySelector('.notice-actions generic-button')) as HTMLElement | null;
    expect(retryBtn).not.toBeNull();

    retryBtn?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('should not treat a role-based access-denied 403 as a missing enrollment', () => {
    mockError.set(apiError('access-denied', 403));
    fixture.detectChanges();

    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
    expect(element().textContent).toContain('Tu rol no tiene acceso a la vitrina de alumnos');
  });

  it('should display the error placeholder with retry for non-enrollment errors', () => {
    mockError.set(new HttpErrorResponse({ status: 500, statusText: 'Internal Server Error' }));
    fixture.detectChanges();

    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
    const placeholder = element().querySelector('generic-empty-state');
    expect(placeholder?.textContent).toContain('No pudimos abrir la vitrina. Volvé a intentarlo.');

    const retryBtn = (placeholder?.querySelector('generic-button button') ??
      placeholder?.querySelector('generic-button')) as HTMLElement | null;
    retryBtn?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('should render action enrollment notice when an explicit action rejects with 403', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    component.actionError.set(apiError('student-not-enrolled', 403));
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');

    component.clearActionError();
    fixture.detectChanges();
    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
  });

  it('clears the purchase notice when the course changes', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    component.registerPurchaseIntent(OFFER);
    fixture.detectChanges();
    expect(element().textContent).toContain('Compra todavía no disponible');

    fixture.componentRef.setInput('courseId', 'COURSE_OTHER_9999');
    fixture.detectChanges();
    expect(component.purchaseIntent()).toBeNull();
    expect(element().textContent).not.toContain('Compra todavía no disponible');
  });

  it('points a student without a selected course to their courses', () => {
    fixture.componentRef.setInput('courseId', undefined);
    fixture.detectChanges();

    expect(element().textContent).toContain('Elegí un curso para abrir su vitrina');
    const cta = element().querySelector('generic-button[routerLink="/roadmap/student"]');
    expect(cta?.textContent).toContain('Ver mis cursos');
  });
});
