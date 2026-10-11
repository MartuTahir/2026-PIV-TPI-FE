import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { PublishDesafioRequest, PublishDesafioResponse } from '../types/desafio-publish.model';
import { DesafioPublishService } from './desafio-publish.service';

describe('DesafioPublishService (tpi-notifications wire contract)', () => {
  let service: DesafioPublishService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(DesafioPublishService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the publish body in snake_case and reads the response as camelCase', () => {
    const payload: PublishDesafioRequest = {
      docenteId: 'docente-1',
      comisionId: 'cohort-1',
      title: 'Desafío final',
      dueDate: '2026-10-01T12:00:00.000Z',
      customNotificationText: 'Dale para adelante',
      studentUserIds: ['student-a', 'student-b'],
    };

    let result: PublishDesafioResponse | undefined;
    service.publish('desafio-1', payload).subscribe(res => (result = res));

    const req = http.expectOne('/api/notifications/docente/desafios/desafio-1/publish');
    expect(req.request.method).toBe('POST');
    // tpi-notifications binds with spring.jackson.property-naming-strategy=SNAKE_CASE: a camelCase
    // key would reach it as null and fail validation (400), while single-word keys such as `title`
    // would still bind and hide the problem.
    expect(req.request.body).toEqual({
      docente_id: 'docente-1',
      comision_id: 'cohort-1',
      title: 'Desafío final',
      due_date: '2026-10-01T12:00:00.000Z',
      custom_notification_text: 'Dale para adelante',
      student_user_ids: ['student-a', 'student-b'],
    });
    req.flush({ event_id: 'event-123', notified_count: 2 });

    expect(result).toEqual({ eventId: 'event-123', notifiedCount: 2 });
  });
});
