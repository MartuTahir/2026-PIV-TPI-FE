import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { PublicProfile } from '../../../core/models/auth.model';
import { ProfileService } from './profile.service';

class HttpGenericServiceStub {
  getEndpoint = '';

  get<T>(endpoint: string, _options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    return of({ id: 'u-1' } as T);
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
});
