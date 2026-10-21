import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../core/config/api.config';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { GitLinkService } from './git-link.service';

describe('GitLinkService (wire contract)', () => {
  let service: GitLinkService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(GitLinkService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('reads authorization_url from the start response as camelCase', () => {
    let authorizationUrl: string | undefined;
    service.start('GITHUB').subscribe(response => (authorizationUrl = response.authorizationUrl));

    const req = controller.expectOne(API.gitLinkStart('GITHUB'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush({ authorization_url: 'https://github.com/login/oauth/authorize?x=1' });

    expect(authorizationUrl).toBe('https://github.com/login/oauth/authorize?x=1');
  });

  it('sends the callback code and state unchanged', () => {
    service.callback('BITBUCKET', { code: 'c', state: 's' }).subscribe();

    const req = controller.expectOne(API.gitLinkCallback('BITBUCKET'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code: 'c', state: 's' });
    req.flush({ provider: 'BITBUCKET', username: 'ana' });
  });

  it('reads linked_at from the list response as camelCase', () => {
    let linkedAt: string | undefined;
    service.list().subscribe(links => (linkedAt = links[0].linkedAt));

    const req = controller.expectOne(API.gitLinks);
    expect(req.request.method).toBe('GET');
    req.flush([{ provider: 'GITHUB', username: 'ana', linked_at: '2026-10-01T00:00:00Z' }]);

    expect(linkedAt).toBe('2026-10-01T00:00:00Z');
  });

  it('unlinks through DELETE', () => {
    service.unlink('GITHUB').subscribe();

    const req = controller.expectOne(API.gitLinkByProvider('GITHUB'));
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('converts the snake_case github-email-mismatch problem to camelCase', () => {
    let error: HttpErrorResponse | undefined;
    service.callback('GITHUB', { code: 'c', state: 's' }).subscribe({
      error: (value: HttpErrorResponse) => (error = value),
    });

    controller.expectOne(API.gitLinkCallback('GITHUB')).flush(
      {
        type: 'https://tpi.utn.edu.ar/errors/github-email-mismatch',
        title: 'github-email-mismatch',
        status: 409,
        detail: 'mismatch',
        instance: '',
        request_id: 'r-1',
        provider: 'GITHUB',
        provider_username: 'ada',
        provider_email: 'a***@gmail.com',
        account_email: 'a***@frc.utn.edu.ar',
      },
      { status: 409, statusText: 'Conflict' },
    );

    const body = error?.error as Record<string, unknown>;
    expect(body['provider']).toBe('GITHUB');
    expect(body['providerUsername']).toBe('ada');
    expect(body['providerEmail']).toBe('a***@gmail.com');
    expect(body['accountEmail']).toBe('a***@frc.utn.edu.ar');
  });

  it('starts the GitLab flow through POST', () => {
    let authorizationUrl: string | undefined;
    service.start('GITLAB').subscribe(response => (authorizationUrl = response.authorizationUrl));

    const req = controller.expectOne(API.gitLinkStart('GITLAB'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush({ authorization_url: 'https://gitlab.com/oauth/authorize?x=1' });

    expect(authorizationUrl).toBe('https://gitlab.com/oauth/authorize?x=1');
  });

  it('sends the GitLab callback code and state unchanged', () => {
    service.callback('GITLAB', { code: 'c', state: 's.GITLAB' }).subscribe();

    const req = controller.expectOne(API.gitLinkCallback('GITLAB'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code: 'c', state: 's.GITLAB' });
    req.flush({ provider: 'GITLAB', username: 'ada' });
  });

  it('unlinks GitLab through DELETE', () => {
    service.unlink('GITLAB').subscribe();

    const req = controller.expectOne(API.gitLinkByProvider('GITLAB'));
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  describe('remembered provider', () => {
    beforeEach(() => sessionStorage.clear());

    for (const provider of ['GITHUB', 'BITBUCKET', 'GITLAB'] as const) {
      it(`gives back ${provider} once`, () => {
        service.rememberProvider(provider);

        expect(service.takeProvider()).toBe(provider);
        expect(service.takeProvider()).toBe('GITHUB'); // read-once: now it falls back
      });
    }

    it('falls back to GITHUB when nothing was remembered', () => {
      expect(service.takeProvider()).toBe('GITHUB');
    });

    it('falls back to GITHUB for an unknown value', () => {
      sessionStorage.setItem('fu.gitLinkProvider', 'GITEA');

      expect(service.takeProvider()).toBe('GITHUB');
    });
  });
});
