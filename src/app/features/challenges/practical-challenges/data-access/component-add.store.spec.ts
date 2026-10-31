import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { ComponentAddStore } from './component-add.store';
import { provideFakeLanguageCatalog } from './language-catalog-testing';
import { challengeEndpoint } from './practical-challenges.service';

const CAPABILITIES = '/api/practical-challenge/technology-catalog/composition-capabilities';
const ID = '42';
const CHALLENGE = `/api${challengeEndpoint(ID)}`;
const ZERO = '0'.repeat(40);

describe('ComponentAddStore', () => {
  let store: ComponentAddStore;
  let http: HttpTestingController;

  async function settle(): Promise<void> {
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
  }

  async function open(status: string, compositionVersion?: number | null): Promise<void> {
    store.open(ID, compositionVersion);
    await settle();
    http.expectOne(CAPABILITIES).flush({ max_components: 4, capabilities: [] });
    http.expectOne(`${CHALLENGE}/composition`).flush({ status });
    await settle();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeLanguageCatalog([], { options: [] }),
      ],
    });
    store = TestBed.inject(ComponentAddStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('keeps a challenge row without a composition version blocked as legacy', async () => {
    await open('ABSENT', null);
    expect(store.block()).toBe('legacy');
    expect(store.needsInitial()).toBe(false);
  });

  it('lets a new draft with a composition version ask for its first composition', async () => {
    await open('ABSENT', 1);
    expect(store.block()).toBeNull();
    expect(store.needsInitial()).toBe(true);
  });

  it('needs no initial composition once the file exists', async () => {
    await open('PRESENT', 1);
    expect(store.block()).toBeNull();
    expect(store.needsInitial()).toBe(false);
  });

  it('posts the initial preview to its own endpoint with snake_case refs and no intent', async () => {
    await open('ABSENT', 1);
    let answer: unknown;
    store
      .initialPreview(
        [
          { ref: 'refs/heads/main', sha: 'a'.repeat(40) },
          { ref: 'refs/heads/tests', sha: null },
        ],
        [{ path: 'Main.java', content: 'class Main {}' }],
      )
      .subscribe(value => (answer = value));
    const request = http.expectOne(`${CHALLENGE}/composition/initial-preview`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      expected_refs: [
        { ref: 'refs/heads/main', sha: 'a'.repeat(40) },
        { ref: 'refs/heads/tests', sha: ZERO },
      ],
      draft: { paths: ['Main.java'] },
    });
    request.flush({
      status: 'PROPOSED',
      proposed_files: [{ path: '.tpi/composition.json', content: '{}' }],
    });
    expect(answer).toEqual({
      status: 'PROPOSED',
      proposedFiles: [{ path: '.tpi/composition.json', content: '{}' }],
    });
  });
});
