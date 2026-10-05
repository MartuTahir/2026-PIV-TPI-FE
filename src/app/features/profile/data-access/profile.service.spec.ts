import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { PublicProfile } from '../../../core/models/auth.model';
import { ProfileService } from './profile.service';

class HttpGenericServiceStub {
  getEndpoint = '';

  get<T>(endpoint: string, _options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    return of({ id: 'u-1' } as T);
  }

  /** The request function the service handed to `resource()`, evaluated on demand. */
  resourceRequest: () => unknown = () => undefined;

  resource(request: () => unknown): object {
    this.resourceRequest = request;
    return {};
  }

  patchEndpoint = '';
  patchBody: unknown;
  patchOptions?: RequestOptions;

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    this.patchOptions = options;
    return of({ city: 'Rosario' } as T);
  }
}

describe('ProfileService', () => {
  let service: ProfileService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(ProfileService);
  });

  it('queries the users-service profile endpoint (no /v1 prefix)', () => {
    let response: PublicProfile | undefined;
    service.getPublicProfile('u-1').subscribe(value => (response = value));

    expect(httpService.getEndpoint).toBe('/api/users/profile/u-1');
    expect(response?.id).toBe('u-1');
  });

  it('reads the extended profile as a resource on /me/profile-details, without snake_case conversion', () => {
    service.profileDetailsResource();

    const request = httpService.resourceRequest() as { url: string; context: HttpContext };
    expect(request.url).toBe('/api/users/me/profile-details');
    expect(request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('patches only the given fields, without snake_case conversion', () => {
    let city: string | null | undefined;
    service.updateProfileDetails({ city: 'Rosario' }).subscribe(value => (city = value.city));

    expect(httpService.patchEndpoint).toBe('/api/users/me/profile-details');
    expect(httpService.patchBody).toEqual({ city: 'Rosario' });
    // users-service is camelCase-native: `timeZone` must not become `time_zone`.
    expect(httpService.patchOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(city).toBe('Rosario');
  });
});
