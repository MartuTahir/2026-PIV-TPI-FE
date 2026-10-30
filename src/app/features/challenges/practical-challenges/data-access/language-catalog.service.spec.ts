import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApplicationRef, signal } from '@angular/core';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { LanguageCatalogService, parseCatalog } from './language-catalog.service';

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
        available_frontend_kinds: ['none', 'angular'],
      },
      {
        code: 'JAVASCRIPT',
        name: 'JavaScript',
        extensions: ['js'],
        default_file: 'src/index.js',
        applicable_dimensions: ['correctness'],
        available_style_checks: [],
        default_style_checks: [],
        challenge_types: ['ALGORITHMS_WITH_AUTOMATIC_TESTS', 'REFACTORING'],
        refactoring: {
          supported: true,
          applicable_dimensions: ['complexity', 'style'],
          available_style_checks: ['NAMING'],
          default_style_checks: ['NAMING'],
        },
      },
    ]);
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(service.languages().map(language => language.code)).toEqual(['JAVA', 'JAVASCRIPT']);
    expect(service.descriptor('JAVA')?.availableFrontendKinds).toEqual(['none', 'angular']);
    expect(service.descriptor('JAVASCRIPT')?.availableFrontendKinds).toEqual(['none']);
    expect(service.descriptor('JAVASCRIPT')?.defaultFile).toBe('src/index.js');
    expect(service.descriptor('JAVASCRIPT')?.challengeTypes).toEqual([
      'ALGORITHMS_WITH_AUTOMATIC_TESTS',
      'REFACTORING',
    ]);
    expect(service.descriptor('JAVASCRIPT')?.refactoring).toEqual({
      supported: true,
      applicableDimensions: ['complexity', 'style'],
      availableStyleChecks: ['NAMING'],
      defaultStyleChecks: ['NAMING'],
    });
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
    expect(service.descriptor('JAVA')?.availableFrontendKinds).toEqual(['none']);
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

  describe('parseCatalog', () => {
    const baseJavaEntry = {
      code: 'JAVA',
      name: 'Java',
      extensions: ['java'],
      defaultFile: 'Main.java',
      applicableDimensions: ['correctness'],
      availableStyleChecks: [],
      defaultStyleChecks: [],
    };

    it('tolerates missing availableFrontendKinds from older backends and defaults to none', () => {
      const parsed = parseCatalog([baseJavaEntry]);
      expect(parsed[0].availableFrontendKinds).toEqual(['none']);
    });

    it('normalizes malformed or mal-typed availableFrontendKinds to none without invalidating catalog', () => {
      const parsed = parseCatalog([
        { ...baseJavaEntry, availableFrontendKinds: 'not-an-array' },
        { ...baseJavaEntry, code: 'JAVA2', availableFrontendKinds: [123, null] },
        { ...baseJavaEntry, code: 'JAVA3', availableFrontendKinds: null },
      ]);
      expect(parsed[0].availableFrontendKinds).toEqual(['none']);
      expect(parsed[1].availableFrontendKinds).toEqual(['none']);
      expect(parsed[2].availableFrontendKinds).toEqual(['none']);
    });

    it('guarantees none is always included even if backend omits it', () => {
      const parsed = parseCatalog([
        { ...baseJavaEntry, availableFrontendKinds: ['angular', 'typescript'] },
      ]);
      expect(parsed[0].availableFrontendKinds).toEqual(['none', 'angular', 'typescript']);
    });

    it('preserves existing none without duplicates', () => {
      const parsed = parseCatalog([
        { ...baseJavaEntry, availableFrontendKinds: ['none', 'angular', 'none'] },
      ]);
      expect(parsed[0].availableFrontendKinds).toEqual(['none', 'angular']);
    });

    it('reads the server-driven challenge types and refactoring capability', () => {
      const parsed = parseCatalog([
        {
          ...baseJavaEntry,
          challenge_types: ['ALGORITHMS_WITH_AUTOMATIC_TESTS', 'REFACTORING'],
          refactoring: {
            supported: true,
            applicable_dimensions: ['complexity', 'style'],
            available_style_checks: ['NAMING'],
            default_style_checks: ['NAMING'],
          },
        },
      ]);
      expect(parsed[0].challengeTypes).toEqual(['ALGORITHMS_WITH_AUTOMATIC_TESTS', 'REFACTORING']);
      expect(parsed[0].refactoring).toEqual({
        supported: true,
        applicableDimensions: ['complexity', 'style'],
        availableStyleChecks: ['NAMING'],
        defaultStyleChecks: ['NAMING'],
      });
    });

    it('ignores a malformed refactoring capability and keeps the language valid', () => {
      const parsed = parseCatalog([
        { ...baseJavaEntry, refactoring: { supported: 'yes' } },
        { ...baseJavaEntry, code: 'JAVA2', refactoring: ['not-an-object'] },
      ]);
      expect(parsed[0].refactoring).toBeUndefined();
      expect(parsed[1].refactoring).toBeUndefined();
    });

    it('throws when the catalog or an entry is invalid', () => {
      expect(() => parseCatalog(null)).toThrow('Invalid language catalog');
      expect(() => parseCatalog([{}])).toThrow('Invalid language catalog entry');
    });
  });
});
