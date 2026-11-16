import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { ReviewChallengeAuthoringService } from '../../data-access/review-challenge-authoring.service';
import { ReviewChallengeAuthoringPageComponent } from './review-challenge-authoring-page.component';

function resourceOf<T>(value: T | undefined) {
  const current = signal<T | undefined>(value);
  return {
    hasValue: (): boolean => current() !== undefined,
    value: current,
    isLoading: signal(false).asReadonly(),
    error: signal<unknown>(undefined).asReadonly(),
    reload: vi.fn(),
    set: current.set,
  };
}

describe('ReviewChallengeAuthoringPageComponent', () => {
  let fixture: ComponentFixture<ReviewChallengeAuthoringPageComponent>;
  let component: ReviewChallengeAuthoringPageComponent;
  let authoring: ReturnType<typeof resourceOf>;
  let status: ReturnType<typeof resourceOf>;
  let service: {
    getAuthoring: ReturnType<typeof vi.fn>;
    contentStatus: ReturnType<typeof vi.fn>;
    saveDraft: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    markReady: ReturnType<typeof vi.fn>;
    anchorPreview: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    authoring = resourceOf(undefined);
    status = resourceOf(undefined);
    service = {
      getAuthoring: vi.fn(() => authoring),
      contentStatus: vi.fn(() => status),
      saveDraft: vi.fn(() => of({ status: 'DRAFT', lockVersion: 4, versionNumber: 1 })),
      preview: vi.fn(() =>
        of({
          files: [
            {
              path: 'src/Main.java',
              status: 'MODIFIED' as const,
              additions: 1,
              deletions: 1,
              hunks: [],
            },
          ],
          warnings: [],
          diffHash: 'd',
        }),
      ),
      markReady: vi.fn(() => of({ status: 'READY', lockVersion: 5, versionNumber: 1 })),
      anchorPreview: vi.fn(() =>
        of({ diffHash: 'd', fingerprint: 'f', valid: true, problems: [] }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [ReviewChallengeAuthoringPageComponent],
      providers: [
        provideFakeI18n(),
        { provide: ReviewChallengeAuthoringService, useValue: service },
        { provide: PermissionsService, useValue: { can: () => true } },
        {
          provide: Router,
          useValue: {
            navigateByUrl: vi.fn().mockResolvedValue(true),
            currentNavigation: () => null,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ challengeId: 'challenge-1' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    })
      .overrideComponent(ReviewChallengeAuthoringPageComponent, { set: { template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(ReviewChallengeAuthoringPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function call<T>(name: string, ...args: unknown[]): T {
    return (component as unknown as Record<string, (...values: unknown[]) => T>)[name](...args);
  }

  it('loads the initial example without saving or publishing it', () => {
    call('loadExample');

    expect(component.title()).toContain('Revisión');
    expect(component.files()).toHaveLength(2);
    expect(component.findings()).toHaveLength(2);
    expect(service.saveDraft).not.toHaveBeenCalled();
    expect(service.markReady).not.toHaveBeenCalled();
  });

  it('holds navigation while the draft has unsaved changes', () => {
    call('loadExample');

    expect(component.canLeave('/courses')).toBe(false);
    expect(component.pendingLeave()).not.toBeNull();
    component.cancelLeave();
    expect(component.pendingLeave()).toBeNull();
  });
  it('saves a draft with the last read lock version', () => {
    component.title.set('Review');
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    component.lockVersion.set(3);

    call('saveDraft');

    expect(service.saveDraft).toHaveBeenCalledWith(
      'challenge-1',
      expect.objectContaining({ lockVersion: 3, files: component.files() }),
    );
    expect(component.lockVersion()).toBe(4);
  });

  it('blocks READY without a current preview and a valid finding', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);

    call('markReady');

    expect(service.markReady).not.toHaveBeenCalled();
    expect(component.problemKeys()).toEqual(
      expect.arrayContaining([
        'vpcr.validation.previewRequired',
        'vpcr.validation.findingRequired',
      ]),
    );
  });

  it('requests a preview for valid changed files', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);

    call('preview');

    expect(service.preview).toHaveBeenCalledWith(
      'challenge-1',
      expect.objectContaining({ files: component.files() }),
    );
    expect(component.hasCurrentPreview()).toBe(true);
  });

  it('marks the preview stale after an edit', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    call('preview');
    component.title.set('Changed');
    call('touch');

    expect(component.previewStale()).toBe(true);
    expect(component.hasCurrentPreview()).toBe(false);
  });

  it('publishes a previewed draft with a valid anchored finding', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    call('preview');
    component.findings.set([
      {
        id: 'f1',
        title: 'Finding',
        severity: 'MAJOR',
        filePath: 'src/Main.java',
        explanation: '',
        anchors: [
          {
            side: 'NEW',
            startLine: 1,
            endLine: 1,
            diffHash: 'd',
            fingerprint: 'f',
          },
        ],
      },
    ]);

    call('markReady');

    expect(service.markReady).toHaveBeenCalledWith('challenge-1');
  });

  it('keeps the local draft and explains a lock conflict', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    service.saveDraft.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    call('saveDraft');

    expect(component.message()).toBe('vpcr.errors.conflict');
    expect(component.files()).toHaveLength(1);
    expect(authoring.reload).toHaveBeenCalled();
  });
  it('adds an anchor returned by the anchor preview', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    component.findings.set([
      {
        id: 'f1',
        title: 'Finding',
        severity: 'MAJOR',
        filePath: 'src/Main.java',
        explanation: '',
        anchors: [],
      },
    ]);
    component.anchorFindingId.set('f1');
    component.anchorSelection.set({
      filePath: 'src/Main.java',
      side: 'NEW',
      startLine: 1,
      endLine: 1,
    });

    call('attachAnchor');

    expect(service.anchorPreview).toHaveBeenCalled();
    expect(component.findings()[0].anchors).toHaveLength(1);
    expect(component.findings()[0].anchors[0].fingerprint).toBe('f');
  });
});
