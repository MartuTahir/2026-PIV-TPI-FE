import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoggerService } from '../../../../core/logger/logger.service';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import { DEFAULT_MENTOR_LOOK } from '../../domain/npc/mentor-look';
import { CourseMentorService, DEFAULT_COURSE_MENTOR } from './course-mentor.service';

const COURSE = 'course-1';
const URL = `/api/roadmap/courses/${COURSE}/mentor`;

describe('CourseMentorService (T-69.2)', () => {
  describe('with HTTP', () => {
    let service: CourseMentorService;
    let http: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      service = TestBed.inject(CourseMentorService);
      http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('reads the name and a sanitized look', async () => {
      const result = service.mentorOf(COURSE);
      const request = http.expectOne(URL);
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush({
        success: true,
        data: { name: 'Marta', look: { hair: 'long', hairColor: 'not-a-color' } },
      });

      expect(await result).toEqual({
        name: 'Marta',
        look: { ...DEFAULT_MENTOR_LOOK, hair: 'long' },
      });
    });

    it('a course that never changed its guide keeps the defaults', async () => {
      const result = service.mentorOf(COURSE);
      http.expectOne(URL).flush({ success: true, data: { name: null, look: null } });

      expect(await result).toEqual(DEFAULT_COURSE_MENTOR);
    });

    it('keeps Hernán when the backend does not answer', async () => {
      const log = vi.spyOn(TestBed.inject(LoggerService), 'error');
      const result = service.mentorOf(COURSE);
      http.expectOne(URL).flush('down', { status: 503, statusText: 'Unavailable' });

      expect(await result).toEqual(DEFAULT_COURSE_MENTOR);
      expect(log).toHaveBeenCalledWith('Course mentor unavailable; using the default guide', {
        status: 503,
      });
    });

    it('saves the cleaned name and the look with PUT', async () => {
      const look = { ...DEFAULT_MENTOR_LOOK, beard: false };
      const saved = firstValueFrom(service.save(COURSE, { name: '  Marta  ', look }));

      const req = http.expectOne(URL);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ name: 'Marta', look });
      // The guide editor shows a failed save under its form: no global toast on top.
      expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      req.flush({ success: true, data: { name: 'Marta', look } });

      expect(await saved).toEqual({ name: 'Marta', look });
    });

    it('sends nulls to go back to the defaults', () => {
      service.save(COURSE, { name: '   ', look: null }).subscribe();

      const req = http.expectOne(URL);
      expect(req.request.body).toEqual({ name: null, look: null });
      req.flush({ success: true, data: { name: null, look: null } });
    });

    it('lets the editor see the error of a refused save', async () => {
      const saved = firstValueFrom(service.save(COURSE, DEFAULT_COURSE_MENTOR));
      http.expectOne(URL).flush({}, { status: 403, statusText: 'Forbidden' });

      await expect(saved).rejects.toBeTruthy();
    });
  });

  it('without HTTP (unit tests of the world) the course keeps Hernán', async () => {
    TestBed.configureTestingModule({});
    expect(await TestBed.inject(CourseMentorService).mentorOf(COURSE)).toEqual(
      DEFAULT_COURSE_MENTOR,
    );
  });
});
