import { HttpErrorResponse, HttpResourceRef, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, throwError } from 'rxjs';

import { Role } from '../../../../core/models/auth.model';
import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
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

  templatesResource(_enabled?: () => boolean): HttpResourceRef<BaseTemplate[] | undefined> {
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
  const courseClosed = signal(false);

  beforeEach(async () => {
    courseClosed.set(false);
    service = new CatalogManageServiceStub();
    await TestBed.configureTestingModule({
      imports: [PublishOfferPageComponent],
      providers: [
        provideRouter([]),
        { provide: CatalogManageService, useValue: service },
        courseMarketContextDouble(courseClosed),
      ],
    }).compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole('PROFESSOR'));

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
    return textOf(fixture);
  }

  it('replaces the form with the closed notice when Courses archived the course', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('app-offer-form')).not.toBeNull();

    courseClosed.set(true);
    fixture.detectChanges();

    expect(text()).toContain('Curso cerrado');
    expect(text()).toContain('no se pueden publicar ni editar ofertas');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-offer-form')).toBeNull();
  });

  it('shows the closed notice, not the raw detail, when tpi-market answers course-closed', () => {
    service.publishResult = throwError(() =>
      apiError('course-closed', 403, 'El curso 3f2a-uuid está cerrado: no admite cambios.'),
    );

    submit();

    expect(text()).toContain('Curso cerrado');
    expect(text()).not.toContain('3f2a-uuid');
    expect(fixture.componentInstance.forbidden()).toBe(false);
    expect(host.querySelector('app-offer-form')).toBeNull();
  });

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
      // A 403 gets its own forbidden state instead (professor-catalog-entry ext. 1),
      // so this exercises the generic callout with a different status.
      service.templatesError.set(
        apiError('service-unavailable', 503, 'Mercado no está disponible en este momento.'),
      );
      fixture.detectChanges();

      expect(text()).toContain('No pudimos cargar las plantillas');
      expect(text()).toContain('Mercado no está disponible en este momento.');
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

const TEMPLATES_URL = '/api/market/templates';

describe('PublishOfferPageComponent · forbidden state (professor-catalog-entry ext. 1)', () => {
  let fixture: ComponentFixture<PublishOfferPageComponent>;
  let http: HttpTestingController;

  function text(): string {
    return textOf(fixture);
  }

  async function renderAs(role: Role): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [PublishOfferPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        courseMarketContextDouble(),
      ],
    }).compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
    http = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(PublishOfferPageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
  }

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('shows the forbidden state and makes no request for a STUDENT', async () => {
    await renderAs('STUDENT');

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    http.expectNone(() => true);
  });

  it('shows the forbidden state instead of the generic callout when templates answer 403', async () => {
    await renderAs('PROFESSOR');

    http
      .expectOne(TEMPLATES_URL)
      .flush(
        { status: 403, detail: 'No estás asignado a esta cohorte.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    expect(text()).not.toContain('No pudimos cargar las plantillas');
  });

  it('loads the templates for a GESTOR', async () => {
    await renderAs('GESTOR');

    http.expectOne(TEMPLATES_URL).flush([]);
    fixture.detectChanges();

    expect(text()).not.toContain('No tenés permisos para gestionar esta vitrina');
  });

  it('shows the forbidden state when the publish submission answers 403', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(TEMPLATES_URL).flush([]);
    fixture.detectChanges();

    fixture.componentInstance.onSubmit(PAYLOAD);
    http
      .expectOne('/api/market/courses/C1/catalog/manage')
      .flush(
        { status: 403, detail: 'No estás asignado a esta cohorte.' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    expect(text()).not.toContain('No pudimos publicar la oferta');
  });

  it('resets the forbidden state when the route navigates to a different course', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(TEMPLATES_URL).flush([]);
    fixture.detectChanges();

    fixture.componentInstance.onSubmit(PAYLOAD);
    http
      .expectOne('/api/market/courses/C1/catalog/manage')
      .flush(
        { status: 403, detail: 'No estás asignado a esta cohorte.' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');

    // The templates resource is keyed only by `canEdit()`, not by `courseId()`, so no
    // new request is made here — this navigation alone must reset the forbidden state.
    fixture.componentRef.setInput('courseId', 'c-2');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).not.toContain('No tenés permisos para gestionar esta vitrina');
    expect(elementOf(fixture).querySelector('app-offer-form')).not.toBeNull();
  });
});
