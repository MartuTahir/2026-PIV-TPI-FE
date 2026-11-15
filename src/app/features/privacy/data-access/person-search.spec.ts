import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../core/config/api.config';

import { PersonSearch, type Person } from './person-search';

describe('PersonSearch', () => {
  let search: PersonSearch;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    search = TestBed.inject(PersonSearch);
    http = TestBed.inject(HttpTestingController);
  });

  it('asks the directory of the institution and shows who each person is', () => {
    let result: readonly Person[] = [];
    search.search('admin', ' alu ').subscribe(people => (result = people));
    const req = http.expectOne(r => r.url === API.usersPaged);
    expect(req.request.params.get('q')).toBe('alu');
    req.flush({
      items: [
        {
          id: 'u1',
          firstNames: 'Ana',
          lastNames: 'Paz',
          email: 'ana@x.edu',
          legajo: '123',
          role: 'STUDENT',
        },
      ],
    });
    expect(result).toEqual([
      { id: 'u1', name: 'Ana Paz', email: 'ana@x.edu', legajo: '123', role: 'STUDENT' },
    ]);
  });

  it('searches the platform accounts by name or e-mail in the platform', () => {
    let result: readonly Person[] = [];
    search.search('platform', 'super').subscribe(people => (result = people));
    http
      .expectOne(r => r.url === API.platformAccounts)
      .flush([
        { id: 'a', firstNames: 'Super', lastNames: 'Admin', email: 's@x.edu', role: 'ADMIN' },
        { id: 'b', firstNames: 'Otra', lastNames: 'Cuenta', email: 'o@x.edu', role: 'ADMIN' },
      ]);
    expect(result.map(person => person.id)).toEqual(['a']);
  });

  it('searches as the staff that loads a request and shows the masked e-mail', () => {
    let result: readonly Person[] = [];
    search.search('staff', 'ana').subscribe(people => (result = people));
    const req = http.expectOne(r => r.url === API.privacyStaffPeople);
    expect(req.request.params.get('q')).toBe('ana');
    req.flush({
      items: [
        {
          userId: 'u9',
          displayName: 'Ana Paz',
          maskedEmail: 'a***@x.edu',
          legajo: '77',
          role: 'STUDENT',
        },
      ],
    });
    expect(result).toEqual([
      { id: 'u9', name: 'Ana Paz', email: 'a***@x.edu', legajo: '77', role: 'STUDENT' },
    ]);
  });
});
