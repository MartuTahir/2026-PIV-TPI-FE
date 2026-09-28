import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, throwError } from 'rxjs';

import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../../core/models/problem-details.model';
import { BaseTemplate, CatalogOfferPublishRequest } from '../../data-access/catalog-manage.models';
import { CatalogManageService } from '../../data-access/catalog-manage.service';
import { PublishOfferPageComponent } from './publish-offer-page.component';

/** Builds the ApiError that authInterceptor throws for a tpi-market problem+json response. */
function apiError(
  slug: string,
  status: number,
  detail: string,
  errors?: { field: string; message: string }[],
): ApiError {
  const problem = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: 'Bad Request',
    status,
    detail,
    instance: '/api/market/courses/COURSE_PROG4_2026/catalog/manage',
    requestId: 'request-1',
    errors,
  } as ProblemDetails;
  return new ApiError(problem, problemTypeSlug(problem));
}

const PAYLOAD: CatalogOfferPublishRequest = {
  templateId: 'tpl-boost-xp',
  itemType: 'BOOST_XP',
  customName: 'Boost de XP',
  coinPrice: 200,
  configuration: { itemType: 'BOOST_XP', multiplier: 0, boostMode: 'PER_EXAM', attempts: 1 },
};

/** Stub of the templates resource. Like the real one, `value()` throws while in error state. */
class CatalogManageServiceStub {
  publishResult: Observable<never> = throwError(() => new Error('not set'));
  readonly templatesValue = signal<BaseTemplate[]>([]);
  readonly templatesLoading = signal(false);
  readonly templatesError = signal<unknown>(undefined);
  reloadCalls = 0;

  templatesResource(): HttpResourceRef<BaseTemplate[] | undefined> {
    return {
      value: () => {
        if (this.templatesError() !== undefined) {
          throw new Error('Cannot read the value of a resource in error state.');
        }
        return this.templatesValue();
      },
      isLoading: this.templatesLoading,
      error: this.templatesError,
      reload: () => {
        this.reloadCalls++;
        return true;
      },
    } as unknown as HttpResourceRef<BaseTemplate[] | undefined>;
  }

  publish(): Observable<never> {
    return this.publishResult;
  }
}

describe('PublishOfferPageComponent', () => {
  let fixture: ComponentFixture<PublishOfferPageComponent>;
  let host: HTMLElement;
  let service: CatalogManageServiceStub;

  beforeEach(async () => {
    service = new CatalogManageServiceStub();
    await TestBed.configureTestingModule({
      imports: [PublishOfferPageComponent],
      providers: [provideRouter([]), { provide: CatalogManageService, useValue: service }],
    }).compileComponents();

    fixture = TestBed.createComponent(PublishOfferPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function submit(): void {
    fixture.componentInstance.onSubmit(PAYLOAD);
    fixture.detectChanges();
  }

  function text(): string {
    return host.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  it('shows the problem detail and marks the invalid fields on a 400 from tpi-market', () => {
    service.publishResult = throwError(() =>
      apiError('validation-error', 400, 'La solicitud contiene campos inválidos.', [
        { field: 'templateId', message: 'La plantilla no existe.' },
        { field: 'configuration.multiplier', message: 'Debe ser al menos 1.10.' },
      ]),
    );

    submit();

    expect(text()).toContain('La solicitud contiene campos inválidos.');
    // The form opens on the template step, so that field error is on screen.
    expect(text()).toContain('La plantilla no existe.');
    expect(fixture.componentInstance.fieldErrors()).toEqual({
      templateId: 'La plantilla no existe.',
      multiplier: 'Debe ser al menos 1.10.',
    });
    expect(fixture.componentInstance.isSubmitting()).toBe(false);
  });

  it('shows the real status when the failure is not problem+json', () => {
    service.publishResult = throwError(() => new HttpErrorResponse({ status: 504 }));

    submit();

    expect(text()).toContain('La solicitud falló (estado 504).');
    expect(text()).not.toContain('undefined');
    expect(fixture.componentInstance.fieldErrors()).toEqual({});
  });

  describe('base templates loading and error (US-3684 T04)', () => {
    function findButton(label: string): HTMLButtonElement | undefined {
      return Array.from(host.querySelectorAll('button')).find(button =>
        button.textContent?.trim().startsWith(label),
      );
    }

    it('shows a spinner instead of the form while the templates load', () => {
      service.templatesLoading.set(true);
      fixture.detectChanges();

      const spinner = host.querySelector('generic-spinner [role="status"]');
      expect(spinner?.getAttribute('aria-label')).toBe('Cargando plantillas...');
      expect(host.querySelector('app-offer-form')).toBeNull();
    });

    it('shows why the templates failed to load, without the form', () => {
      service.templatesError.set(
        apiError('access-denied', 403, 'Acceso denegado: permisos insuficientes.'),
      );
      fixture.detectChanges();

      expect(text()).toContain('No pudimos cargar las plantillas');
      expect(text()).toContain('Acceso denegado: permisos insuficientes.');
      expect(host.querySelector('app-offer-form')).toBeNull();
    });

    it('asks for the templates again from the retry button', () => {
      service.templatesError.set(new HttpErrorResponse({ status: 504 }));
      fixture.detectChanges();

      expect(text()).toContain('La solicitud falló (estado 504).');

      findButton('Reintentar')?.click();

      expect(service.reloadCalls).toBe(1);
    });

    it('shows the form once the templates are loaded', () => {
      expect(host.querySelector('app-offer-form')).not.toBeNull();
      expect(text()).not.toContain('No pudimos cargar las plantillas');
    });
  });
});
