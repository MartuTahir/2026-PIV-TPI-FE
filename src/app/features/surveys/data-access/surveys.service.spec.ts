import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../core/http';
import { SurveysService } from './surveys.service';

describe('SurveysService', () => {
  it('reads the surveys quietly: the list page shows its own error', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(SurveysService);
    TestBed.tick();

    const request = http.expectOne('/api/v1/surveys');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush([]);
    http.verify();
  });
});
