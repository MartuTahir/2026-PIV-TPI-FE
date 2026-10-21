import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApplicationRef, signal } from '@angular/core';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { LanguageCatalogService } from './language-catalog.service';

describe('LanguageCatalogService', () => {
  const user_id = signal<string | null>('professor');
  let http: HttpTestingController;
  let service: LanguageCatalogService;
  beforeEach(() => {
    user_id.set('professor');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: TokenStoreService, useValue: { userId: user_id } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(LanguageCatalogService);
  });
  afterEach(() => http.verify());
  it('shares the catalog within a session and converts snake_case metadata', async () => {
    TestBed.tick();
    http.expectOne('/api/practical-challenge/languages').flush([
      {
        code: 'JAVA',
        name: 'Java',
        extensions: ['java'],
        default_file: 'Main.java',
        applicable_dimensions: ['correctness', 'performance', 'complexity', 'style'],
        available_style_checks: [],
        default_style_checks: [],
      },
      {
        code: 'JAVASCRIPT',
        name: 'JavaScript',
        extensions: ['js'],
        default_file: 'src/index.js',
        applicable_dimensions: ['correctness'],
        available_style_checks: [],
        default_style_checks: [],
      },
    ]);
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(service.languages().map(language => language.code)).toEqual(['JAVA', 'JAVASCRIPT']);
    expect(service.descriptor('JAVASCRIPT')?.defaultFile).toBe('src/index.js');
    expect(TestBed.inject(LanguageCatalogService)).toBe(service);
    http.expectNone('/api/practical-challenge/languages');
  });
  it('falls back to Java when the catalog fails', () => {
    TestBed.tick();
    http
      .expectOne('/api/practical-challenge/languages')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    TestBed.tick();
    expect(service.languages().map(language => language.code)).toEqual(['JAVA']);
    expect(service.definition('JAVA').monacoId).toBe('java');
  });
  it('clears the cache on logout and reloads for a new session', () => {
    TestBed.tick();
    http.expectOne('/api/practical-challenge/languages').flush([]);
    user_id.set(null);
    TestBed.tick();
    expect(service.languages().map(language => language.code)).toEqual(['JAVA']);
    user_id.set('student');
    TestBed.tick();
    http.expectOne('/api/practical-challenge/languages').flush([]);
  });
});
