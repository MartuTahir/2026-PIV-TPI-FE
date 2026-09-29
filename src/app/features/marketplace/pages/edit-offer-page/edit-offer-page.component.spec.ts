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
import { CatalogManageService } from '../../data-access/catalog-manage.service';
import { EditOfferPageComponent } from './edit-offer-page.component';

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
    instance: '/api/market/courses/COURSE_PROG4_2026/catalog/manage/7',
    requestId: 'request-1',
    errors,
  } as ProblemDetails;
  return new ApiError(problem, problemTypeSlug(problem));
}

/** Raw tpi-market manage offer, as the catalog resource returns it. */
const RAW_OFFER = {
  id: 7,
  courseId: 'COURSE_PROG4_2026',
  templateId: 'tpl-shield-base',
  itemType: 'SHIELD',
  name: 'Escudo Rúnico',
  description: 'Te protege cuando un desafío te sale mal.',
  coinPrice: 350,
  totalStock: 10,
  availableStock: 8,
  unitsSold: 2,
  limitedStock: true,
  active: true,
  configuration: { charges: 2, applicableChallenges: 'ALL' },
};

class CatalogManageServiceStub {
  readonly catalogValue = signal<unknown[] | undefined>([RAW_OFFER]);
  readonly catalogError = signal<unknown>(undefined);
  updateResult: Observable<never> = throwError(() => new Error('not set'));

  catalogResource(): HttpResourceRef<unknown[] | undefined> {
    return {
      value: this.catalogValue,
      isLoading: signal(false),
      error: this.catalogError,
      reload: () => true,
    } as unknown as HttpResourceRef<unknown[] | undefined>;
  }

  update(): Observable<never> {
    return this.updateResult;
  }
}

describe('EditOfferPageComponent', () => {
  let fixture: ComponentFixture<EditOfferPageComponent>;
  let host: HTMLElement;
  let service: CatalogManageServiceStub;

  beforeEach(async () => {
    service = new CatalogManageServiceStub();
    await TestBed.configureTestingModule({
      imports: [EditOfferPageComponent],
      providers: [provideRouter([]), { provide: CatalogManageService, useValue: service }],
    }).compileComponents();

    fixture = TestBed.createComponent(EditOfferPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    fixture.componentRef.setInput('offerId', '7');
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function submit(): void {
    fixture.componentInstance.onSubmit({ customName: 'x', totalStock: 1 });
    fixture.detectChanges();
  }

  function text(): string {
    return host.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  it('shows the problem detail and marks the invalid fields on a 400 from tpi-market', () => {
    service.updateResult = throwError(() =>
      apiError('validation-error', 400, 'La solicitud contiene campos inválidos.', [
        { field: 'customName', message: 'El nombre es demasiado corto.' },
        { field: 'totalStock', message: 'No puede ser menor que las unidades vendidas.' },
      ]),
    );

    submit();

    expect(text()).toContain('La solicitud contiene campos inválidos.');
    // The edit form opens on the general step, so the name error is on screen.
    expect(text()).toContain('El nombre es demasiado corto.');
    expect(fixture.componentInstance.fieldErrors()).toEqual({
      customName: 'El nombre es demasiado corto.',
      totalStock: 'No puede ser menor que las unidades vendidas.',
    });
    expect(fixture.componentInstance.isSubmitting()).toBe(false);
  });

  it('shows the real status when the failure is not problem+json', () => {
    service.updateResult = throwError(() => new HttpErrorResponse({ status: 502 }));

    submit();

    expect(text()).toContain('La solicitud falló (estado 502).');
    expect(text()).not.toContain('undefined');
  });

  it('shows the problem detail when the catalog cannot be loaded', () => {
    service.catalogError.set(
      apiError('professor-not-assigned', 403, 'No estás asignado a este curso.'),
    );
    fixture.detectChanges();

    expect(text()).toContain('No pudimos cargar la oferta');
    expect(text()).toContain('No estás asignado a este curso.');
  });
});
