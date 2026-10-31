import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../core/http';

import { TeacherContentViewService, teacherViewEndpoint } from './teacher-content-view.service';

describe('TeacherContentViewService', () => {
  let service: TeacherContentViewService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TeacherContentViewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the preview without the global toast, since the page shows the failure', () => {
    service.view('content-1');
    TestBed.tick();

    const request = http.expectOne(`/api${teacherViewEndpoint('content-1')}`);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ contentId: 'content-1', questions: [] });
  });
});
