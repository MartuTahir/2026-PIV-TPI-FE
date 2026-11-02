import assert from 'node:assert/strict';
import test from 'node:test';

import { findDoubleErrors } from './error-toast-rules.mjs';

const ROOT = process.cwd();

/** A service with the given members and a page that calls `method` with `call` handling it. */
function scenario({ service, page, template = '' }) {
  const files = new Map([
    [
      'src/app/things.service.ts',
      `import { HttpGenericService, skipErrorToast } from './core/http';
export class ThingsService {
  private readonly http = inject(HttpGenericService);
${service}
}`,
    ],
    [
      'src/app/things.page.ts',
      `@Component({ selector: 'app-things', templateUrl: './things.page.html' })
export class ThingsPage {
  private readonly things = inject(ThingsService);
  readonly error = signal('');
  readonly saving = signal(false);
${page}
}`,
    ],
  ]);
  return findDoubleErrors(
    files,
    path => (path.endsWith('things.page.html') ? template : undefined),
    ROOT,
  );
}

const save = `  save(): Observable<void> {
    return this.http.post<void>('/things', {});
  }`;

test('flags a loud request whose caller shows its failure', () => {
  const findings = scenario({
    service: save,
    page: `  run(): void {
    this.things.save().subscribe({ error: () => this.error.set('No se pudo guardar') });
  }`,
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].target, 'ThingsService.save');
  assert.equal(findings[0].kind, 'error shown by the caller');
});

test('flags a loud request whose caller absorbs its failure', () => {
  const findings = scenario({
    service: save,
    page: `  run(): void {
    this.things.save().pipe(catchError(() => of(null))).subscribe();
  }`,
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].kind, 'error absorbed by the caller');
});

test('leaves a handler that only resets state: the toast is the one notice', () => {
  const findings = scenario({
    service: save,
    page: `  run(): void {
    this.things.save().subscribe({ error: () => this.saving.set(false) });
  }`,
  });
  assert.deepEqual(findings, []);
});

test('accepts a request that skips the toast, directly or through a helper', () => {
  const direct = `  save(): Observable<void> {
    return this.http.post<void>('/things', {}, { context: skipErrorToast() });
  }`;
  const viaHelper = `  private ownErrors(): HttpContext {
    return new HttpContext().set(SKIP_ERROR_TOAST, true);
  }
  save(): Observable<void> {
    return this.http.post<void>('/things', {}, { context: this.ownErrors() });
  }`;
  const page = `  run(): void {
    this.things.save().subscribe({ error: () => this.error.set('No se pudo guardar') });
  }`;
  assert.deepEqual(scenario({ service: direct, page }), []);
  assert.deepEqual(scenario({ service: viaHelper, page }), []);
});

test('lets a method with options leave the choice to its caller', () => {
  const service = `  save(options?: RequestOptions): Observable<void> {
    return this.http.post<void>('/things', {}, options);
  }`;
  const quietCaller = `  run(): void {
    this.things.save({ context: skipErrorToast() }).subscribe({ error: () => this.error.set('x') });
  }`;
  const loudCaller = `  run(): void {
    this.things.save().subscribe({ error: () => this.error.set('x') });
  }`;
  assert.deepEqual(scenario({ service, page: quietCaller }), []);
  assert.equal(scenario({ service, page: loudCaller }).length, 1);
});

test('flags a resource whose error the template shows', () => {
  const service = `  listResource(): HttpResourceRef<string[] | undefined> {
    return this.http.resource<string[]>(() => '/things');
  }`;
  const page = `  readonly list = this.things.listResource();`;
  const findings = scenario({
    service,
    page,
    template: '@if (list.error()) { <app-error-state /> }',
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].kind, 'resource error shown');
});
