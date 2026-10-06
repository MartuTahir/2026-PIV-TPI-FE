import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { MeResponse, PublicProfile } from '../../../core/models/auth.model';
import { ProfileService } from './profile.service';

interface Call {
  method: string;
  endpoint: string;
  body?: unknown;
  options?: RequestOptions;
}

const SLOT = { url: 'https://storage.test/avatars/u-1?sig=abc', key: 'avatars/u-1/new.png' };

class HttpGenericServiceStub {
  readonly calls: Call[] = [];

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'GET', endpoint, options });
    return of({ id: 'u-1' } as T);
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'POST', endpoint, body, options });
    return of(SLOT as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'PUT', endpoint, body, options });
    return of({ id: 'u-1', avatarUrl: 'https://cdn.test/new.png' } as T);
  }

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'PATCH', endpoint, body, options });
    return of({ description: 'Hola' } as T);
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'DELETE', endpoint, options });
    return of(undefined as T);
  }
}

describe('ProfileService', () => {
  let service: ProfileService;
  let httpService: HttpGenericServiceStub;
  let storage: HttpTestingController;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HttpGenericService, useValue: httpService },
      ],
    });
    service = TestBed.inject(ProfileService);
    storage = TestBed.inject(HttpTestingController);
  });

  afterEach(() => storage.verify());

  it('queries the users-service profile endpoint (no /v1 prefix)', () => {
    let response: PublicProfile | undefined;
    service.getPublicProfile('u-1').subscribe(value => (response = value));

    expect(httpService.calls[0].endpoint).toBe('/api/users/profile/u-1');
    expect(response?.id).toBe('u-1');
  });

  it('reads and patches the bio on profile-details without case conversion', () => {
    service.profileDetails().subscribe();
    service.updateDescription('Hola').subscribe();

    expect(httpService.calls.map(call => [call.method, call.endpoint])).toEqual([
      ['GET', '/api/users/me/profile-details'],
      ['PATCH', '/api/users/me/profile-details'],
    ]);
    expect(httpService.calls[1].body).toEqual({ description: 'Hola' });
    expect(httpService.calls[1].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('uploads the photo to the presigned URL and then confirms its key', () => {
    const file = new File(['png-bytes'], 'me.png', { type: 'image/png' });
    let me: MeResponse | undefined;

    service.uploadAvatar(file).subscribe(value => (me = value));

    expect(httpService.calls[0]).toMatchObject({
      method: 'POST',
      endpoint: '/api/users/me/avatar/upload-url',
      body: { contentType: 'image/png', size: file.size },
    });

    const upload = storage.expectOne(SLOT.url);
    expect(upload.request.method).toBe('PUT');
    expect(upload.request.body).toBe(file);
    expect(upload.request.headers.get('Content-Type')).toBe('image/png');
    expect(upload.request.withCredentials).toBe(false);
    expect(httpService.calls).toHaveLength(1);

    upload.flush(null);

    expect(httpService.calls[1]).toMatchObject({
      method: 'PUT',
      endpoint: '/api/users/me/avatar',
      body: { key: SLOT.key },
    });
    expect(me?.avatarUrl).toBe('https://cdn.test/new.png');
  });

  it('does not confirm the key when the storage upload fails', () => {
    const file = new File(['png-bytes'], 'me.png', { type: 'image/png' });
    let failed = false;

    service.uploadAvatar(file).subscribe({ error: () => (failed = true) });
    storage.expectOne(SLOT.url).flush(null, { status: 403, statusText: 'Forbidden' });

    expect(failed).toBe(true);
    expect(httpService.calls.map(call => call.method)).toEqual(['POST']);
  });

  it('removes the photo with DELETE /me/avatar', () => {
    service.removeAvatar().subscribe();

    expect(httpService.calls[0]).toMatchObject({
      method: 'DELETE',
      endpoint: '/api/users/me/avatar',
    });
  });
});
