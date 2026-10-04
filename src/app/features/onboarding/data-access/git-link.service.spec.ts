import { provideHttpClient, withInterceptors } from '@angular/common/http';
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
});
