import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';

import { TeacherGitAuthorizationService } from './teacher-git-authorization.service';

describe('TeacherGitAuthorizationService', () => {
  let service: TeacherGitAuthorizationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TeacherGitAuthorizationService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TeacherGitAuthorizationService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('creates exactly one authorization with the device label', () => {
    service.create('challenge/1', { device_label: 'Notebook' }).subscribe();
    const request = http.expectOne(
      '/api/practical-challenge/challenges/challenge%2F1/git-local/authorizations',
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ device_label: 'Notebook' });
    request.flush({});
  });

  it('lists and revokes without adding public GETs', () => {
    service.list('c1').subscribe();
    const list = http.expectOne('/api/practical-challenge/challenges/c1/git-local/authorizations');
    expect(list.request.method).toBe('GET');
    list.flush([]);
    service.revoke('c1', 'a/1').subscribe();
    const revoke = http.expectOne(
      '/api/practical-challenge/challenges/c1/git-local/authorizations/a%2F1',
    );
    expect(revoke.request.method).toBe('DELETE');
    revoke.flush(null);
  });
});
