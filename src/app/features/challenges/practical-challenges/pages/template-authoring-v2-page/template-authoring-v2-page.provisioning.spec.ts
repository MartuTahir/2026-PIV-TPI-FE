import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';

import {
  AUTHORING_DRAFT_VERSION,
  readAuthoringDraft,
  writeAuthoringDraft,
} from '../../data-access/authoring-draft.store';
import {
  ChallengeProvisioningHint,
  ChallengeProvisioningStatus,
  ChallengeProvisioningStatusResponse,
  TemplateSource,
} from '../../data-access/challenge-authoring.models';
import {
  ChallengeAuthoringService,
  ChallengeAuthoringWriteError,
} from '../../data-access/challenge-authoring.service';
import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { RubricAuthoringService } from '../../data-access/rubric-authoring.service';
import { DRAFT_STORAGE, MemoryDraftStorage } from '../../data-access/workspace-draft.store';
import { TemplateAuthoringV2PageComponent } from './template-authoring-v2-page.component';

describe('TemplateAuthoringV2PageComponent provisioning', () => {
  const MAIN = 'src/main/java/ar/edu/utn/Main.java';
  const UTIL = 'src/main/java/ar/edu/utn/Util.java';
  const resource = (): {
    isLoading: () => boolean;
    error: () => unknown;
    hasValue: () => boolean;
    value: () => unknown;
    reload: ReturnType<typeof vi.fn>;
  } => ({
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
    hasValue: (): boolean => false,
    value: (): unknown => undefined,
    reload: vi.fn(),
  });
  const reply = (
    status: ChallengeProvisioningStatus,
    extra: Partial<ChallengeProvisioningStatusResponse> = {},
  ): ChallengeProvisioningStatusResponse => ({
    challengeId: 'challenge-1',
    status,
    retryable: true,
    errorCode: null,
    baselineMatches: null,
    updatedAt: '2026-10-17T10:00:00Z',
    ...extra,
  });
  const detail = {
    id: 'challenge-1',
    title: 'Suma',
    statement: '',
    difficulty: 'BASIC',
    type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
    language: 'JAVA',
    repositoryUrl: '',
    versionCommitSha: '',
  };
  const snapshot: WorkspaceFileDto[] = [
    { path: MAIN, content: 'class Main {}' },
    { path: UTIL, content: 'class Util {}' },
  ];

  const api = {
    challenge: resource(),
    templateFiles: resource(),
    contentStatus: resource(),
    select: vi.fn(),
    reload: vi.fn(),
    templateSource: (): TemplateSource => 'REPOSITORY',
    provisioningHint: (): ChallengeProvisioningHint | undefined => undefined,
    provisioningStatus: vi.fn(),
    retryProvisioning: vi.fn(),
    readTemplateFiles: vi.fn(),
    syncTemplate: vi.fn(),
  };
  const rubricApi = { profiles: resource(), rubric: resource(), select: vi.fn(), reload: vi.fn() };
  const toast = { info: vi.fn() };
  let fixture: ComponentFixture<TemplateAuthoringV2PageComponent>;
  let storage: MemoryDraftStorage;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const banner = (): HTMLElement | null => host().querySelector('#provisioning-banner');
  const saveButton = (): HTMLElement =>
    host().querySelector<HTMLElement>('.challenge-actions generic-button[variant="gold"]')!;
  const saveControl = (): HTMLButtonElement =>
    saveButton().querySelector<HTMLButtonElement>('button')!;
  const saveDisabled = (): boolean => saveControl().disabled;

  const render = (options: {
    files?: WorkspaceFileDto[];
    source?: TemplateSource;
    status?: ChallengeProvisioningStatus | null;
    errorCode?: string;
    hint?: ChallengeProvisioningHint;
    hasDetail?: boolean;
  }): void => {
    api.challenge.hasValue = (): boolean => options.hasDetail ?? true;
    api.challenge.value = (): unknown => ({
      ...detail,
      ...(options.status
        ? { provisioningStatus: options.status, provisioningErrorCode: options.errorCode ?? null }
        : {}),
    });
    api.templateFiles.hasValue = (): boolean => true;
    api.templateFiles.value = (): unknown => options.files ?? snapshot;
    api.templateSource = (): TemplateSource => options.source ?? 'REPOSITORY';
    api.provisioningHint = (): ChallengeProvisioningHint | undefined => options.hint;
    fixture = TestBed.createComponent(TemplateAuthoringV2PageComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    toast.info.mockClear();
    api.challenge = resource();
    api.templateFiles = resource();
    api.contentStatus = resource();
    api.templateSource = (): TemplateSource => 'REPOSITORY';
    api.provisioningStatus.mockReset();
    api.retryProvisioning.mockReset();
    api.readTemplateFiles.mockReset();
    api.syncTemplate.mockReset();
    storage = new MemoryDraftStorage();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
    TestBed.configureTestingModule({
      imports: [TemplateAuthoringV2PageComponent],
      providers: [
        { provide: ToastService, useValue: toast },
        { provide: ChallengeAuthoringService, useValue: api },
        { provide: RubricAuthoringService, useValue: rubricApi },
        { provide: DRAFT_STORAGE, useValue: storage },
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
            queryParamMap: new BehaviorSubject(convertToParamMap({})).asObservable(),
          },
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('behaves as today when the backend reports nothing: no banner, no polling, save enabled', () => {
    render({});
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);
    fixture.detectChanges();
    vi.advanceTimersByTime(30_000);

    expect(banner()).toBeNull();
    expect(api.provisioningStatus).not.toHaveBeenCalled();
    expect(saveDisabled()).toBe(false);
  });

  it('shows the banner and gates Save while PROVISIONING, keeping the draft local', () => {
    api.provisioningStatus.mockReturnValue(of(reply('PROVISIONING')));
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);
    fixture.detectChanges();

    expect(banner()?.textContent).toContain('Creando el repositorio en GitHub...');
    expect(banner()?.querySelector('[role]')?.getAttribute('role')).toBe('status');
    expect(saveControl().hasAttribute('disabled')).toBe(true);
    expect(saveButton().getAttribute('title')).toContain('cuando termine de crearse');
    fixture.componentInstance.save();
    expect(api.syncTemplate).not.toHaveBeenCalled();
    expect(readAuthoringDraft(storage, 'challenge-1')?.files.length).toBe(2);
    expect(readAuthoringDraft(storage, 'challenge-1')?.originalSource).toBe('SNAPSHOT');
  });

  it('uses the challenge detail to show the banner without template headers', () => {
    api.provisioningStatus.mockReturnValue(of(reply('PROVISIONING')));
    render({ status: 'PROVISIONING' });

    expect(banner()).not.toBeNull();
    expect(api.provisioningStatus).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(api.provisioningStatus).toHaveBeenCalledTimes(1);
  });

  it('clears the banner and enables Save when the repository becomes READY with the same content', () => {
    api.provisioningStatus.mockReturnValue(of(reply('READY', { baselineMatches: true })));
    api.readTemplateFiles.mockReturnValue(of(snapshot));
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);
    fixture.detectChanges();

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();

    expect(api.provisioningStatus).toHaveBeenCalledTimes(1);
    expect(api.readTemplateFiles).toHaveBeenCalledWith('challenge-1');
    expect(banner()).toBeNull();
    expect(saveDisabled()).toBe(false);
    expect(fixture.componentInstance.draftFiles().find(f => f.path === MAIN)?.content).toBe(
      'class Main { int a; }',
    );
    expect(readAuthoringDraft(storage, 'challenge-1')?.originalSource).toBe('REPOSITORY');
  });

  it('re-applies disjoint local edits on top of a different repository baseline', () => {
    api.provisioningStatus.mockReturnValue(of(reply('READY', { baselineMatches: false })));
    api.readTemplateFiles.mockReturnValue(
      of([
        { path: MAIN, content: 'class Main {}' },
        { path: UTIL, content: 'class Util { /* from repo */ }' },
      ]),
    );
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();

    const draft = fixture.componentInstance.draftFiles();
    expect(draft.find(f => f.path === MAIN)?.content).toBe('class Main { int a; }');
    expect(draft.find(f => f.path === UTIL)?.content).toBe('class Util { /* from repo */ }');
    expect(fixture.componentInstance.conflictPaths()).toEqual([]);
    expect(fixture.componentInstance.pendingChanges()).toBe(1);
    expect(saveDisabled()).toBe(false);
    // The re-applied case needs a visible notice, not only the screen-reader status.
    const notice = host().querySelector<HTMLElement>('.provisioning-banners #baseline-notice');
    expect(notice).not.toBeNull();
    expect(notice?.textContent).toContain(
      'El repositorio tenía cambios respecto de la plantilla inicial',
    );

    // Discarding drops the notice with the edits it announced.
    fixture.componentInstance.cancelChanges();
    fixture.detectChanges();
    expect(host().querySelector('#baseline-notice')).toBeNull();
  });

  it('clears the baseline notice after a successful save', () => {
    api.provisioningStatus.mockReturnValue(of(reply('READY', { baselineMatches: false })));
    api.readTemplateFiles.mockReturnValue(
      of([
        { path: MAIN, content: 'class Main {}' },
        { path: UTIL, content: 'class Util { /* from repo */ }' },
      ]),
    );
    api.syncTemplate.mockReturnValue(of({ commitSha: 'sha-1', branch: 'main', timestamp: '' }));
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(host().querySelector('#baseline-notice')).not.toBeNull();

    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(host().querySelector('#baseline-notice')).toBeNull();
  });

  it('keeps the draft and lists the files when the repository changed the same path', () => {
    api.provisioningStatus.mockReturnValue(of(reply('READY', { baselineMatches: false })));
    api.readTemplateFiles.mockReturnValue(
      of([
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ]),
    );
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();

    expect(fixture.componentInstance.conflictPaths()).toEqual([MAIN]);
    expect(fixture.componentInstance.draftFiles().find(f => f.path === MAIN)?.content).toBe(
      'class Main { int a; }',
    );
    expect(host().textContent).toContain('Revisá estos archivos');
    expect(host().querySelector('.conflict-files')?.textContent).toContain(MAIN);
    // With conflicts the review callout is the visible flow; no extra baseline notice.
    expect(host().querySelector('#baseline-notice')).toBeNull();

    fixture.componentInstance.useRepositoryVersions();
    fixture.detectChanges();
    expect(fixture.componentInstance.draftFiles().find(f => f.path === MAIN)?.content).toBe(
      'class Main { /* repo */ }',
    );
    expect(fixture.componentInstance.conflictPaths()).toEqual([]);
  });

  it('blocks Save and offers a retry when the repository content cannot be verified', () => {
    api.provisioningStatus.mockReturnValue(of(reply('READY')));
    api.readTemplateFiles.mockReturnValueOnce(throwError(() => ({ status: 503 })));
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();

    expect(host().textContent).toContain('No pudimos verificar el repositorio');
    expect(saveDisabled()).toBe(true);
    api.readTemplateFiles.mockReturnValue(of(snapshot));
    fixture.componentInstance.verifyBaseline();
    fixture.detectChanges();
    expect(saveDisabled()).toBe(false);
  });

  it('shows FAILED with the error code and retries without touching the draft', () => {
    api.retryProvisioning.mockReturnValue(of(reply('PROVISIONING')));
    api.provisioningStatus.mockReturnValue(of(reply('PROVISIONING')));
    render({ source: 'SNAPSHOT', status: 'FAILED', errorCode: 'GITHUB_RATE_LIMIT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);
    fixture.detectChanges();

    expect(banner()?.querySelector('[role]')?.getAttribute('role')).toBe('alert');
    expect(banner()?.textContent).toContain('GITHUB_RATE_LIMIT');
    expect(saveDisabled()).toBe(true);
    host().querySelector<HTMLButtonElement>('#provisioning-banner button')?.click();
    fixture.detectChanges();

    expect(api.retryProvisioning).toHaveBeenCalledWith('challenge-1');
    expect(banner()?.textContent).toContain('Creando el repositorio en GitHub...');
    expect(fixture.componentInstance.draftFiles().find(f => f.path === MAIN)?.content).toBe(
      'class Main { int a; }',
    );
  });

  it('treats a 409 challenge-provisioning on save as the provisioning state, not an error', () => {
    api.provisioningStatus.mockReturnValue(of(reply('PROVISIONING')));
    api.syncTemplate.mockReturnValue(
      throwError(
        () =>
          new ChallengeAuthoringWriteError(409, 'provisioning', {
            type: 'https://tpi.utn.frc/errors/challenge-provisioning',
            title: undefined,
            detail: undefined,
            retryAfter: '3',
          }),
      ),
    );
    render({});
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);
    fixture.detectChanges();

    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(banner()?.textContent).toContain('Creando el repositorio en GitHub...');
    expect(fixture.componentInstance.saveError()).toBe('');
    expect(host().textContent).not.toContain('No se pudieron guardar');
    expect(saveDisabled()).toBe(true);
    vi.advanceTimersByTime(2999);
    expect(api.provisioningStatus).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(api.provisioningStatus).toHaveBeenCalledTimes(1);
  });

  it('stops polling when the page is destroyed', () => {
    api.provisioningStatus.mockReturnValue(of(reply('PROVISIONING')));
    render({ source: 'SNAPSHOT' });

    vi.advanceTimersByTime(1000);
    expect(api.provisioningStatus).toHaveBeenCalledTimes(1);
    fixture.destroy();
    vi.advanceTimersByTime(60_000);

    expect(api.provisioningStatus).toHaveBeenCalledTimes(1);
  });

  it('restores the local draft after a reload while still PROVISIONING', () => {
    writeAuthoringDraft(storage, {
      version: AUTHORING_DRAFT_VERSION,
      challengeId: 'challenge-1',
      savedAt: '2026-10-17T10:00:00.000Z',
      files: [
        { path: MAIN, content: 'local edit' },
        { path: UTIL, content: 'class Util {}' },
      ],
      originalPaths: snapshot.map(f => f.path),
      originalFiles: snapshot,
      originalSource: 'SNAPSHOT',
    });
    api.provisioningStatus.mockReturnValue(of(reply('PROVISIONING')));

    render({ source: 'SNAPSHOT' });

    expect(fixture.componentInstance.draftFiles().find(f => f.path === MAIN)?.content).toBe(
      'local edit',
    );
    expect(banner()).not.toBeNull();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('re-bases a snapshot draft instead of discarding it once the repository is served', () => {
    writeAuthoringDraft(storage, {
      version: AUTHORING_DRAFT_VERSION,
      challengeId: 'challenge-1',
      savedAt: '2026-10-17T10:00:00.000Z',
      files: [
        { path: MAIN, content: 'local edit' },
        { path: UTIL, content: 'class Util {}' },
      ],
      originalPaths: snapshot.map(f => f.path),
      originalFiles: snapshot,
      originalSource: 'SNAPSHOT',
    });

    render({
      source: 'REPOSITORY',
      files: [
        { path: MAIN, content: 'class Main {}' },
        { path: UTIL, content: 'class Util { /* repo */ }' },
      ],
    });

    const draft = fixture.componentInstance.draftFiles();
    expect(draft.find(f => f.path === MAIN)?.content).toBe('local edit');
    expect(draft.find(f => f.path === UTIL)?.content).toBe('class Util { /* repo */ }');
    expect(readAuthoringDraft(storage, 'challenge-1')?.originalSource).toBe('REPOSITORY');
  });

  it('starts the banner and polling from the create hint before the challenge detail arrives', () => {
    api.provisioningStatus.mockReturnValue(of(reply('PROVISIONING')));
    // REPOSITORY source: the seeding effect never observes provisioning on its own,
    // so only the create hint can start the banner and the polling here.
    render({
      source: 'REPOSITORY',
      hasDetail: false,
      hint: { challengeId: 'challenge-1', status: 'PROVISIONING', errorCode: null },
    });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);
    fixture.detectChanges();

    expect(api.challenge.hasValue()).toBe(false);
    expect(banner()?.textContent).toContain('Creando el repositorio en GitHub...');
    expect(saveDisabled()).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(api.provisioningStatus).toHaveBeenCalledTimes(1);
    expect(banner()).not.toBeNull();
  });

  it('restores the conflict review from the persisted draft after a reload', () => {
    writeAuthoringDraft(storage, {
      version: AUTHORING_DRAFT_VERSION,
      challengeId: 'challenge-1',
      savedAt: '2026-10-17T10:00:00.000Z',
      files: [
        { path: MAIN, content: 'class Main { int a; }' },
        { path: UTIL, content: 'class Util {}' },
      ],
      originalPaths: snapshot.map(f => f.path),
      originalFiles: [
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ],
      originalSource: 'REPOSITORY',
      conflictPaths: [MAIN],
    });

    render({
      files: [
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ],
    });

    expect(fixture.componentInstance.conflictPaths()).toEqual([MAIN]);
    expect(fixture.componentInstance.draftFiles().find(f => f.path === MAIN)?.content).toBe(
      'class Main { int a; }',
    );
    expect(host().textContent).toContain('Revisá estos archivos');
    expect(host().querySelector('.conflict-files')?.textContent).toContain(MAIN);
  });

  it('keeps the "keep mine" resolution after a reload', () => {
    api.provisioningStatus.mockReturnValue(of(reply('READY', { baselineMatches: false })));
    api.readTemplateFiles.mockReturnValue(
      of([
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ]),
    );
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(fixture.componentInstance.conflictPaths()).toEqual([MAIN]);

    fixture.componentInstance.keepConflictingChanges();
    fixture.detectChanges();
    expect(readAuthoringDraft(storage, 'challenge-1')?.conflictPaths).toEqual([]);

    fixture.destroy();
    render({
      files: [
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ],
    });

    expect(fixture.componentInstance.conflictPaths()).toEqual([]);
    expect(fixture.componentInstance.draftFiles().find(f => f.path === MAIN)?.content).toBe(
      'class Main { int a; }',
    );
    expect(host().textContent).not.toContain('Revisá estos archivos');
  });

  it('leaves no conflict behind when the draft is discarded before the reload', () => {
    api.provisioningStatus.mockReturnValue(of(reply('READY', { baselineMatches: false })));
    api.readTemplateFiles.mockReturnValue(
      of([
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ]),
    );
    render({ source: 'SNAPSHOT' });
    fixture.componentInstance.editContent('class Main { int a; }', MAIN);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(fixture.componentInstance.conflictPaths()).toEqual([MAIN]);

    fixture.componentInstance.cancelChanges();
    fixture.detectChanges();
    // Discarding removes the whole draft, so the stored conflict list goes with it.
    expect(readAuthoringDraft(storage, 'challenge-1')).toBeNull();

    fixture.destroy();
    render({
      files: [
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ],
    });

    expect(fixture.componentInstance.conflictPaths()).toEqual([]);
    expect(host().textContent).not.toContain('Revisá estos archivos');
  });

  it('drops a persisted conflict when its path was resolved before the reload', () => {
    writeAuthoringDraft(storage, {
      version: AUTHORING_DRAFT_VERSION,
      challengeId: 'challenge-1',
      savedAt: '2026-10-17T10:00:00.000Z',
      files: [
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ],
      originalPaths: snapshot.map(f => f.path),
      originalFiles: [
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ],
      originalSource: 'REPOSITORY',
      conflictPaths: [MAIN],
    });

    render({
      files: [
        { path: MAIN, content: 'class Main { /* repo */ }' },
        { path: UTIL, content: 'class Util {}' },
      ],
    });

    expect(fixture.componentInstance.conflictPaths()).toEqual([]);
    expect(host().textContent).not.toContain('Revisá estos archivos');
  });
});
