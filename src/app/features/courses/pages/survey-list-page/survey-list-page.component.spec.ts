import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';

import { PendingSurvey } from '../../data-access/survey.models';
import { SurveysService } from '../../data-access/surveys.service';
import { SurveyListPageComponent } from './survey-list-page.component';

const LOAD_ERROR =
  'No pudimos cargar las encuestas pendientes. Tocá Reintentar; si sigue pasando, probá de nuevo en unos minutos.';

class SurveysServiceStub {
  readonly refreshPendingSurveys = vi.fn((): Observable<PendingSurvey[]> => of([]));
}

describe('SurveyListPageComponent', () => {
  let fixture: ComponentFixture<SurveyListPageComponent>;
  let service: SurveysServiceStub;

  async function render(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [SurveyListPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: SurveysService, useValue: service },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SurveyListPageComponent);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    service = new SurveysServiceStub();
  });

  it('shows a translated text with the next step when the surveys fail to load', async () => {
    service.refreshPendingSurveys.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 0 })),
    );

    await render();

    expect(text()).toContain(LOAD_ERROR);
  });

  it('shows the text of the backend code instead of its detail', async () => {
    service.refreshPendingSurveys.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              type: 'about:blank',
              title: 'Conflict',
              status: 409,
              detail: 'Enrollment of student s-1 is not active',
              instance: '/course/students/me/pending-surveys',
              requestId: 'req-1',
              code: 'COURSE_ENROLLMENT_INVALID_STATE',
            },
            null,
          ),
      ),
    );

    await render();

    expect(text()).toContain(
      'La inscripción ya está en ese estado o no admite este cambio. Recargá la lista.',
    );
    expect(text()).not.toContain('is not active');
  });

  it('loads the surveys again from the retry button', async () => {
    service.refreshPendingSurveys.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 0 })),
    );
    await render();

    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(button => button.textContent?.includes('Reintentar'));
    retry?.click();
    fixture.detectChanges();

    expect(service.refreshPendingSurveys).toHaveBeenCalledTimes(2);
    expect(text()).not.toContain(LOAD_ERROR);
  });
});
