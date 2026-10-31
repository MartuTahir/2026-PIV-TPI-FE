import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { MINI_PROFILES_BY_IDS_ENDPOINT, StudentNamesService } from './student-names.service';

describe('StudentNamesService', () => {
  let http: HttpTestingController;
  let service: StudentNamesService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(StudentNamesService);
  });
  afterEach(() => http.verify());

  it('pide los nombres de varios alumnos en una sola llamada y salta los que no encuentra', () => {
    let result: ReadonlyMap<string, string> | undefined;
    service.names(['a', 'b', 'a', 'c']).subscribe(names => (result = names));
    const request = http.expectOne(MINI_PROFILES_BY_IDS_ENDPOINT);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ user_ids: ['a', 'b', 'c'] });
    request.flush([
      { id: 'a', found: true, first_names: 'Ana', last_names: 'Perez' },
      { id: 'b', found: false },
      { id: 'c', found: true, first_names: 'Cris', last_names: null },
    ]);
    expect([...result!]).toEqual([
      ['a', 'Ana Perez'],
      ['c', 'Cris'],
    ]);
  });

  it('parte los ids en pedidos de 200', () => {
    const ids = Array.from({ length: 201 }, (_, index) => 'id-' + index);
    service.names(ids).subscribe();
    const requests = http.match(MINI_PROFILES_BY_IDS_ENDPOINT);
    expect(
      requests.map(request => (request.request.body as { user_ids: string[] }).user_ids.length),
    ).toEqual([200, 1]);
    requests.forEach(request => request.flush([]));
  });

  it('sin ids no llama, y si falla devuelve un mapa vacio', () => {
    let empty: ReadonlyMap<string, string> | undefined;
    service.names([]).subscribe(names => (empty = names));
    expect(empty?.size).toBe(0);

    let failed: ReadonlyMap<string, string> | undefined;
    service.names(['a']).subscribe(names => (failed = names));
    http
      .expectOne(MINI_PROFILES_BY_IDS_ENDPOINT)
      .flush({}, { status: 403, statusText: 'Forbidden' });
    expect(failed?.size).toBe(0);
  });
});
