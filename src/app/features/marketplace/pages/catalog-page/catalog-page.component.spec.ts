import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MarketplaceService } from '../../data-access/marketplace.service';
import { CatalogPageComponent } from './catalog-page.component';

describe('CatalogPageComponent with Enrollment Checks (US-1036 · Task #1041)', () => {
  let fixture: ComponentFixture<CatalogPageComponent>;
  let component: CatalogPageComponent;

  const mockValue = signal<unknown[] | undefined>(undefined);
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
    items: fakeResource,
  };

  beforeEach(async () => {
    mockValue.set(undefined);
    mockIsLoading.set(false);
    mockError.set(undefined);
    reloadSpy.mockReset();

    await TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        {
          provide: MarketplaceService,
          useValue: fakeMarketplaceService,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogPageComponent);
    component = fixture.componentInstance;
  });

  it('should display items when query succeeds and student is enrolled (CA1)', () => {
    mockValue.set([{ id: 1, name: 'Escudo protector' }]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.items-list')).not.toBeNull();
    expect(element.textContent).toContain('Escudo protector');
    expect(element.querySelector('app-course-enrollment-notice')).toBeNull();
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

    const element = fixture.nativeElement as HTMLElement;
    const noticeEl = element.querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');
    expect(noticeEl?.textContent).toContain(
      'El mercado está reservado exclusivamente para estudiantes matriculados en este curso',
    );
  });

  it('should display the "no se pudo verificar tu matrícula" notice with retry on 503 timeout (CA3)', () => {
    const error = new HttpErrorResponse({
      status: 503,
      statusText: 'Service Unavailable',
      error: {
        type: 'https://tpi.utn.frc/errors/course-service-unavailable',
        title: 'Service Unavailable',
        status: 503,
        detail: 'El servicio de Cursos no se encuentra disponible.',
      },
    });

    mockError.set(error);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const noticeEl = element.querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No se pudo verificar tu matrícula');
    expect(noticeEl?.textContent).toContain('El servicio de Cursos no respondió a tiempo');

    const retryBtn = (noticeEl?.querySelector('.notice-actions generic-button button') ??
      noticeEl?.querySelector('.notice-actions generic-button')) as HTMLElement | null;
    expect(retryBtn).not.toBeNull();

    retryBtn?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('should display generic error callout for non-enrollment errors', () => {
    const error = new HttpErrorResponse({
      status: 500,
      statusText: 'Internal Server Error',
    });

    mockError.set(error);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-course-enrollment-notice')).toBeNull();
    expect(element.querySelector('generic-callout[tone="red"]')).not.toBeNull();
    expect(element.textContent).toContain(
      'Unable to load the placeholder example for this feature.',
    );
  });

  it('should render action enrollment notice when an explicit action rejects with 403', () => {
    mockValue.set([{ id: 1, name: 'Vida extra' }]);
    fixture.detectChanges();

    const actionError = new HttpErrorResponse({
      status: 403,
      error: {
        type: 'https://tpi.utn.frc/errors/student-not-enrolled',
        message: 'Student not enrolled in course',
      },
    });

    component.actionError.set(actionError);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const noticeEl = element.querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');

    component.clearActionError();
    fixture.detectChanges();
    expect(element.querySelector('app-course-enrollment-notice')).toBeNull();
  });
});
