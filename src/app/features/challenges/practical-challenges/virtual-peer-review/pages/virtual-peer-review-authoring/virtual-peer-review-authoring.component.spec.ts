import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { GenericButton, GenericButtonStyle, GenericCard, GenericCallout, GenericInput, GenericSelect, GenericSpinner, GenericTextarea, GenericTitle, GenericBadge } from '@2026-p4-fe/ui';

import { VpcrReviewChallengeAuthoringResponse } from '../../data-access';
import { VpcrAuthoringService } from '../../data-access/vpcr-authoring.service';
import { VirtualPeerReviewAuthoringComponent } from './virtual-peer-review-authoring.component';
import { Component, input } from '@angular/core';

@Component({ selector: 'app-vpcr-diff-preview', template: '<div>diff preview</div>' })
class DiffPreviewStubComponent {
  readonly files = input<unknown[]>([]);
}

describe('VirtualPeerReviewAuthoringComponent', () => {
  let fixture: ComponentFixture<VirtualPeerReviewAuthoringComponent>;
  let component: VirtualPeerReviewAuthoringComponent;
  let authoringService: { getAuthoring: ReturnType<typeof vi.fn>; saveDraft: ReturnType<typeof vi.fn>; markReady: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };

  const challengeId = 'challenge-1';

  const authoringResponse: VpcrReviewChallengeAuthoringResponse = {
    title: 'Título',
    statement: 'Enunciado',
    language: 'JAVA',
    contentLanguage: 'es',
    pullRequest: {
      number: 1,
      title: 'PR',
      description: 'Desc',
      author: 'prof-1',
      state: 'OPEN',
      headBranch: 'feature/abc',
      baseBranch: 'main',
    },
    conventions: [],
    files: [],
    evaluationConfigRef: null,
    contentVersionId: 'v-1',
    versionNumber: 1,
    lockVersion: 0,
    status: 'DRAFT',
    contentHash: 'hash',
    problems: [],
    warnings: [],
    expectedFindings: [],
  };

  beforeEach(() => {
    authoringService = {
      getAuthoring: vi.fn(),
      saveDraft: vi.fn(),
      markReady: vi.fn(),
    };
    router = {
      navigate: vi.fn().mockResolvedValue(true),
    };

    TestBed.configureTestingModule({
      imports: [
        CommonModule,
        FormsModule,
        GenericButton,
        GenericButtonStyle,
        GenericCard,
        GenericCallout,
        GenericInput,
        GenericSelect,
        GenericSpinner,
        GenericTextarea,
        GenericTitle,
        GenericBadge,
        DiffPreviewStubComponent,
      ],
      providers: [
        provideSpanishI18n(),
        { provide: VpcrAuthoringService, useValue: authoringService },
        { provide: Router, useValue: router },
      ],
    });
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(VirtualPeerReviewAuthoringComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', challengeId);
    authoringService.getAuthoring.mockReturnValue(undefined);
    authoringService.saveDraft.mockReturnValue(undefined);
    authoringService.markReady.mockReturnValue(undefined);
  });

  it('should load content when challengeId input changes', () => {
    authoringService.getAuthoring.mockImplementation(() => of(authoringResponse));

    fixture.detectChanges();

    expect(authoringService.getAuthoring).toHaveBeenCalledWith(challengeId, undefined);
    expect(component.challengeResponse()).toEqual(authoringResponse);
  });

  it('should save draft when form is valid', () => {
    component.form.set({
      title: 'Título',
      statement: 'Enunciado',
      pullRequest: {
        number: null,
        title: null,
        description: null,
        author: null,
        state: null,
        headBranch: null,
        baseBranch: null,
      },
      conventions: [],
      language: 'JAVA',
      contentLanguage: 'es',
      evaluationConfigRef: null,
      lockVersion: null,
      files: [{ path: 'src/Main.java', originalContent: 'orig', modifiedContent: 'mod' }],
      expectedFindings: [],
    });

    authoringService.saveDraft.mockImplementation(() => of(authoringResponse));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    saveButton.click();

    expect(authoringService.saveDraft).toHaveBeenCalledWith(challengeId, expect.objectContaining({ title: 'Título' }));
  });

  it('should publish draft when ready', () => {
    component.form.set({
      title: 'Título',
      statement: 'Enunciado',
      pullRequest: {
        number: null,
        title: null,
        description: null,
        author: null,
        state: null,
        headBranch: null,
        baseBranch: null,
      },
      conventions: [],
      language: 'JAVA',
      contentLanguage: 'es',
      evaluationConfigRef: null,
      lockVersion: null,
      files: [{ path: 'src/Main.java', originalContent: 'orig', modifiedContent: 'mod' }],
      expectedFindings: [],
    });

    authoringService.markReady.mockImplementation(() => of({ ...authoringResponse, status: 'READY' }));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const publishButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="success"]')!;
    publishButton.click();

    expect(authoringService.markReady).toHaveBeenCalledWith(challengeId);
  });

  it('should navigate back when cancel is clicked', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const cancelButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="ghost"]')!;
    cancelButton.click();

    expect(router.navigate).toHaveBeenCalledWith(['/challenges']);
  });

  it('should add a new file when add file button is clicked', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const addFileButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="ghost"]:last-of-type')!;
    addFileButton.click();

    expect(component.form().files.length).toBe(1);
    expect(component.form().files[0].path).toBe('');
  });

  it('should add expected finding when add finding button is clicked', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const addFindingButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="ghost"]')!;
    addFindingButton.click();

    expect(component.form().expectedFindings?.length).toBe(1);
    expect(component.form().expectedFindings![0].title).toBe('');
  });
});
