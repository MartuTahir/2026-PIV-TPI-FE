import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import {
  ChallengeAuthoringService,
  ChallengeAuthoringWriteError,
} from '../../data-access/challenge-authoring.service';
import { WriteHttpResponseError } from '../../data-access/write-http-error';
import { ChallengeContentPageComponent } from './challenge-content-page.component';

describe('ChallengeContentPageComponent', () => {
  const resourceStub = {
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
    hasValue: (): boolean => false,
    value: (): unknown => undefined,
    reload: vi.fn(),
  };

  const serviceStub = {
    challenge: { ...resourceStub },
    templateFiles: { ...resourceStub },
    contentStatus: { ...resourceStub },
    select: vi.fn(),
    reload: vi.fn(),
    updateStatement: vi.fn(),
    syncTemplate: vi.fn(),
  };

  const readyChallenge = {
    id: 'challenge-1',
    title: 'Suma',
    statement: 'Consigna',
    difficulty: 'BASIC',
    type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
    language: 'JAVA',
    repositoryUrl: 'https://git.test/org/repo',
    versionCommitSha: 'sha-0',
  };

  let fixture: ComponentFixture<ChallengeContentPageComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const setChallenge = (id = 'challenge-1'): void => {
    fixture.componentRef.setInput('challengeId', id);
  };

  const parseCase = (
    content: string | undefined,
  ): { visibility: string; input: string; expectedOutput: string } =>
    JSON.parse(content ?? '{}') as { visibility: string; input: string; expectedOutput: string };

  const seedReady = (files: { path: string; content: string }[]): void => {
    serviceStub.challenge.hasValue = (): boolean => true;
    serviceStub.challenge.value = (): unknown => readyChallenge;
    serviceStub.templateFiles.hasValue = (): boolean => true;
    serviceStub.templateFiles.value = (): unknown => files;
    setChallenge();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.challenge = { ...resourceStub };
    serviceStub.templateFiles = { ...resourceStub };
    serviceStub.contentStatus = { ...resourceStub };
    TestBed.configureTestingModule({
      imports: [ChallengeContentPageComponent],
      providers: [{ provide: ChallengeAuthoringService, useValue: serviceStub }, provideRouter([])],
    });
    fixture = TestBed.createComponent(ChallengeContentPageComponent);
  });

  it('selects the challenge carried by the route parameter', () => {
    setChallenge();
    fixture.detectChanges();

    expect(serviceStub.select).toHaveBeenCalledWith('challenge-1');
  });

  it('seeds the statement form and the working copy from the loaded content', () => {
    seedReady([{ path: 'template/starter/Main.java', content: 'class Main {}' }]);
    fixture.detectChanges();

    expect(fixture.componentInstance.statementForm.getRawValue().statement).toBe('Consigna');
    expect(fixture.componentInstance.draft()).toEqual([
      { path: 'template/starter/Main.java', content: 'class Main {}' },
    ]);
  });

  it('adds a public test under tests/public with a JSON case template', () => {
    fixture.detectChanges();

    fixture.componentInstance.addForm.controls.kind.setValue('test-public');
    fixture.componentInstance.onKindChange();
    fixture.componentInstance.addForm.controls.name.setValue('suma');
    fixture.componentInstance.addFile();

    const added = fixture.componentInstance
      .draft()
      .find(file => file.path === 'template/tests/public/suma.json');
    expect(added).toBeDefined();
    const parsed = parseCase(added?.content);
    expect(parsed.visibility).toBe('PUBLIC');
    expect(parsed.input).toBe('');
    expect(parsed.expectedOutput).toBe('');
  });

  it('adds a private test under tests/private with PRIVATE visibility', () => {
    fixture.detectChanges();

    fixture.componentInstance.addForm.controls.kind.setValue('test-private');
    fixture.componentInstance.onKindChange();
    fixture.componentInstance.addForm.controls.name.setValue('secreta.json');
    fixture.componentInstance.addFile();

    const added = fixture.componentInstance
      .draft()
      .find(file => file.path === 'template/tests/private/secreta.json');
    expect(added).toBeDefined();
    expect(parseCase(added?.content).visibility).toBe('PRIVATE');
  });

  it('does not add a file whose path already exists', () => {
    seedReady([{ path: 'template/starter/Main.java', content: 'x' }]);
    fixture.detectChanges();

    fixture.componentInstance.addForm.setValue({ kind: 'starter', name: 'Main.java', content: '' });
    fixture.componentInstance.addFile();

    expect(fixture.componentInstance.addError()).toContain('Ya existe');
    expect(fixture.componentInstance.draft().length).toBe(1);
  });

  it('retires a loaded file through deletedPaths on save', () => {
    seedReady([
      { path: 'template/starter/Main.java', content: 'class Main {}' },
      { path: 'template/tests/public/case-1.json', content: '{}' },
    ]);
    serviceStub.syncTemplate.mockReturnValue(
      of({ commitSha: 'sha-1', branch: 'main', timestamp: '2026-01-01T00:00:00Z' }),
    );
    fixture.detectChanges();

    fixture.componentInstance.removeFile('template/tests/public/case-1.json');
    fixture.componentInstance.saveContent();

    expect(serviceStub.syncTemplate).toHaveBeenCalledWith(
      [{ path: 'template/starter/Main.java', content: 'class Main {}' }],
      ['template/tests/public/case-1.json'],
    );
  });

  it('saves the statement through the service', () => {
    seedReady([]);
    serviceStub.updateStatement.mockReturnValue(of({ id: 'challenge-1' }));
    fixture.detectChanges();

    fixture.componentInstance.statementForm.setValue({ statement: 'Nueva consigna' });
    fixture.componentInstance.saveStatement();

    expect(serviceStub.updateStatement).toHaveBeenCalledWith('Nueva consigna');
    expect(fixture.componentInstance.statementSaved()).toBe(true);
  });

  it('shows the incomplete-content message when a save is rejected with a 400', () => {
    seedReady([{ path: 'template/starter/Main.java', content: 'x' }]);
    serviceStub.syncTemplate.mockReturnValue(
      throwError(() => new ChallengeAuthoringWriteError(400, 'incomplete')),
    );
    fixture.detectChanges();

    fixture.componentInstance.saveContent();

    expect(fixture.componentInstance.contentError()).toContain('incompleto');
  });

  it('shows the problem title, detail, type and retry delay for a rejected save', () => {
    seedReady([{ path: 'template/starter/Main.java', content: 'x' }]);
    serviceStub.syncTemplate.mockReturnValue(
      throwError(
        () =>
          new ChallengeAuthoringWriteError(429, 'rate limited', {
            type: 'https://example.test/problems/rate-limited',
            title: 'Límite de uso alcanzado',
            detail: 'Esperá antes de sincronizar nuevamente.',
            retryAfter: '45',
          }),
      ),
    );
    fixture.detectChanges();

    fixture.componentInstance.saveContent();

    expect(fixture.componentInstance.contentError()).toContain('Límite de uso alcanzado');
    expect(fixture.componentInstance.contentError()).toContain(
      'Esperá antes de sincronizar nuevamente.',
    );
    expect(fixture.componentInstance.contentError()).toContain(
      'https://example.test/problems/rate-limited',
    );
    expect(fixture.componentInstance.contentError()).toContain('Retry-After: 45');
  });

  it('shows a protocol error instead of a network fallback for an empty success body', () => {
    seedReady([{ path: 'template/starter/Main.java', content: 'x' }]);
    serviceStub.syncTemplate.mockReturnValue(
      throwError(() => new WriteHttpResponseError('empty-body', 'POST /template/sync')),
    );
    fixture.detectChanges();

    fixture.componentInstance.saveContent();

    expect(fixture.componentInstance.contentError()).toContain(
      'el servidor respondió sin el contenido esperado',
    );
    expect(fixture.componentInstance.contentError()).not.toContain('Revisá tu conexión');
  });

  it('shows not-found when the challenge resource is in error', () => {
    serviceStub.challenge.error = (): unknown => ({ status: 404 });
    setChallenge();

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(nativeText()).toContain('No se pudo cargar el desafío');
  });
});
