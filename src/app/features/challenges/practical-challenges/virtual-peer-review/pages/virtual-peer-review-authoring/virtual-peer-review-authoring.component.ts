import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { TPipe } from '../../../../../core/i18n';
import { I18nPort } from '../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericCallout,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
  GenericTitle,
  GenericSpinner,
  GenericBadge,
} from '@2026-p4-fe/ui';

import {
  VpcrReviewChallengeRequest,
  VpcrReviewChallengeAuthoringResponse,
  VpcrPullRequest,
  VpcrExpectedFindingInput,
  VpcrExpectedFindingAnchorInput,
} from '../../data-access';
import { VpcrAuthoringService } from '../../data-access/vpcr-authoring.service';
import { VpcrDiffPreviewComponent } from '../../ui/vpcr-diff-preview/vpcr-diff-preview.component';

@Component({
  selector: 'app-virtual-peer-review-authoring',
  standalone: true,
    imports: [
    CommonModule,
    FormsModule,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericCallout,
    GenericInput,
    GenericSelect,
    GenericSelectOption,
    GenericTextarea,
    GenericTitle,
    GenericSpinner,
    GenericBadge,
    VpcrDiffPreviewComponent,
  ],
  template: `
    <div class="vpcr-authoring">
      <!-- Header -->
      <header class="authoring-header">
        <div class="header-content">
          <generic-title [level]="2">{{ 'vpcr.authoring.title' | t }}</generic-title>
          
          @if (challengeResponse()) {
            <generic-badge variant="secondary">
              {{ challengeResponse()?.status === 'READY' ? ('vpcr.statusReady' | t) : ('vpcr.statusDraft' | t) }}
            </generic-badge>
          }
        </div>
        
        <div class="header-actions">
          @if (saving()) {
            <generic-spinner size="sm" />
          } @else {
            @if (challengeResponse()?.status === 'READY') {
              <generic-button variant="primary" size="md" (click)="createNewDraft()">
                {{ 'vpcr.authoring.newDraft' | t }}
              </generic-button>
            } @else {
              <generic-button
                variant="primary"
                size="md"
                [disabled]="!canSave()"
                (click)="saveDraft()"
              >
                {{ 'common.save' | t }}
              </generic-button>
              
              <generic-button
                variant="success"
                size="md"
                [disabled]="!canPublish()"
                (click)="publish()"
              >
                {{ 'vpcr.authoring.publish' | t }}
              </generic-button>
            }
          }
          
          <generic-button variant="ghost" size="md" (click)="goBack()">
            {{ 'common.cancel' | t }}
          </generic-button>
        </div>
      </header>

      <!-- Error state -->
      @if (error()) {
        <generic-callout tone="danger">
          <p>{{ error() }}</p>
        </generic-callout>
      }

      <!-- Loading state -->
      @if (loading()) {
        <div class="loading-state">
          <generic-spinner size="lg" />
          <p>{{ 'vpcr.loading' | t }}</p>
        </div>
      }

      <!-- Main form -->
      @if (!loading() && !error()) {
        <div class="authoring-form">
          <!-- Basic Info Section -->
          <section class="form-section">
            <generic-card>
              <h3>{{ 'vpcr.authoring.basicInfo' | t }}</h3>
              
              <generic-input
                [label]="'vpcr.authoring.titleLabel' | t"
                [required]="true"
                [value]="form().title"
                (valueChange)="updateForm({ title: $event })"
              />

              <generic-textarea
                [label]="'vpcr.authoring.statementLabel' | t"
                [required]="true"
                [value]="form().statement"
                (valueChange)="updateForm({ statement: $event })"
                [rows]="4"
              />

              <generic-input
                [label]="'vpcr.authoring.languageLabel' | t"
                [required]="true"
                [value]="form().language"
                (valueChange)="updateForm({ language: $event })"
              />

              <generic-input
                [label]="'vpcr.authoring.contentLanguageLabel' | t"
                [value]="form().contentLanguage"
                (valueChange)="updateForm({ contentLanguage: $event })"
              />
            </generic-card>
          </section>

          <!-- Pull Request Section -->
          <section class="form-section">
            <generic-card>
              <h3>{{ 'vpcr.authoring.pullRequest' | t }}</h3>
              
              <div class="pr-grid">
                <generic-input
                  [label]="'vpcr.prTitle' | t"
                  [value]="form().pullRequest.title ?? ''"
                  (valueChange)="updatePullRequest({ title: $event })"
                />

                <generic-input
                  [label]="'vpcr.prAuthor' | t"
                  [value]="form().pullRequest.author ?? ''"
                  (valueChange)="updatePullRequest({ author: $event })"
                />

                <generic-input
                  [label]="'vpcr.headBranch' | t"
                  [value]="form().pullRequest.headBranch ?? ''"
                  (valueChange)="updatePullRequest({ headBranch: $event })"
                />

                <generic-input
                  [label]="'vpcr.baseBranch' | t"
                  [value]="form().pullRequest.baseBranch ?? ''"
                  (valueChange)="updatePullRequest({ baseBranch: $event })"
                />

                <generic-select
                  [label]="'vpcr.prState' | t"
                  [value]="form().pullRequest.state ?? ''"
                  [options]="prStateOptions"
                  (valueChange)="updatePullRequest({ state: $event })"
                />

                <generic-input
                  [label]="'vpcr.prNumber' | t"
                  [value]="form().pullRequest.number?.toString() ?? ''"
                  (valueChange)="updatePullRequest({ number: $event ? Number($event) : null })"
                  type="number"
                />
              </div>

              <generic-textarea
                [label]="'vpcr.prDescription' | t"
                [value]="form().pullRequest.description ?? ''"
                (valueChange)="updatePullRequest({ description: $event })"
                [rows]="3"
              />
            </generic-card>
          </section>

          <!-- Conventions Section -->
          <section class="form-section">
            <generic-card>
              <h3>{{ 'vpcr.conventions' | t }}</h3>
              
              <div class="conventions-editor">
                @for (convention of form().conventions; track $index) {
                  <div class="convention-item">
                    <generic-input
                      [value]="convention"
                      (valueChange)="updateConvention($index, $event)"
                    />
                    <button genericButton variant="ghost" class="remove-btn" (click)="removeConvention($index)">×</button>
                  </div>
                } @empty {
                  <p class="empty-hint">{{ 'vpcr.authoring.noConventions' | t }}</p>
                }
                
                <generic-button variant="ghost" size="sm" (click)="addConvention()">
                  {{ 'vpcr.authoring.addConvention' | t }}
                </generic-button>
              </div>
            </generic-card>
          </section>

          <!-- Files Section -->
          <section class="form-section">
            <generic-card>
              <h3>{{ 'vpcr.authoring.files' | t }}</h3>
              
              <div class="files-editor">
                @for (file of form().files; track $index) {
                  <div class="file-item">
                    <div class="file-path-input">
                      <generic-input
                        [label]="'vpcr.filePath' | t"
                        [value]="file.path"
                        (valueChange)="updateFilePath($index, $event)"
                      />
                    </div>
                    
                    <div class="file-content-grid">
                      <div class="file-content-input">
                        <span class="label">{{ 'vpcr.originalContent' | t }}</span>
                        <generic-textarea
                          [value]="file.originalContent ?? ''"
                          (valueChange)="updateFileOriginalContent($index, $event)"
                          [rows]="6"
                        />
                      </div>
                      
                      <div class="file-content-input">
                        <span class="label">{{ 'vpcr.modifiedContent' | t }}</span>
                        <generic-textarea
                          [value]="file.modifiedContent ?? ''"
                          (valueChange)="updateFileModifiedContent($index, $event)"
                          [rows]="6"
                        />
                      </div>
                    </div>
                    
                    <button genericButton variant="ghost" class="remove-btn" (click)="removeFile($index)">× {{ 'common.remove' | t }}</button>
                  </div>
                } @empty {
                  <p class="empty-hint">{{ 'vpcr.authoring.noFiles' | t }}</p>
                }
                
                <generic-button variant="ghost" size="sm" (click)="addFile()">
                  {{ 'vpcr.authoring.addFile' | t }}
                </generic-button>
              </div>
            </generic-card>
          </section>

          <!-- Expected Findings Section -->
          <section class="form-section">
            <generic-card>
              <h3>{{ 'vpcr.authoring.expectedFindings' | t }}</h3>

              <div class="findings-editor">
                @for (finding of form().expectedFindings ?? []; track $index) {
                  <div class="finding-item">
                    <div class="finding-header">
                      <generic-input
                        [label]="'vpcr.authoring.findingTitle' | t"
                        [value]="finding.title ?? ''"
                        (valueChange)="updateExpectedFinding($index, { title: $event })"
                      />
                      <generic-select
                        [label]="'vpcr.authoring.findingSeverity' | t"
                        [value]="finding.severity ?? ''"
                        [options]="severityOptions"
                        (valueChange)="updateExpectedFinding($index, { severity: $event })"
                      />
                      <button genericButton variant="ghost" class="remove-finding-btn" (click)="removeExpectedFinding($index)">×</button>
                    </div>

                    <div class="finding-body">
                      <generic-input
                        [label]="'vpcr.authoring.findingFilePath' | t"
                        [value]="finding.filePath ?? ''"
                        (valueChange)="updateExpectedFinding($index, { filePath: $event })"
                      />
                      <generic-textarea
                        [label]="'vpcr.authoring.findingExplanation' | t"
                        [value]="finding.explanation ?? ''"
                        (valueChange)="updateExpectedFinding($index, { explanation: $event })"
                        [rows]="2"
                      />
                    </div>

                    <div class="anchors-editor">
                      <h4>{{ 'vpcr.authoring.findingAnchors' | t }}</h4>
                      @for (anchor of finding.anchors ?? []; track $index2) {
                        <div class="anchor-item">
                          <generic-select
                            [label]="'vpcr.authoring.findingAnchorSide' | t"
                            [value]="anchor.side ?? ''"
                            [options]="sideOptions"
                            (valueChange)="updateAnchor($index, $index2, { side: $event })"
                          />
                          <generic-input
                            [label]="'vpcr.authoring.findingAnchorStartLine' | t"
                            [value]="anchor.startLine?.toString() ?? ''"
                            (valueChange)="updateAnchor($index, $index2, { startLine: $event ? Number($event) : null })"
                            type="number"
                          />
                          <generic-input
                            [label]="'vpcr.authoring.findingAnchorEndLine' | t"
                            [value]="anchor.endLine?.toString() ?? ''"
                            (valueChange)="updateAnchor($index, $index2, { endLine: $event ? Number($event) : null })"
                            type="number"
                          />
                          <button genericButton variant="ghost" class="remove-anchor-btn" (click)="removeAnchor($index, $index2)">×</button>
                        </div>
                      } @empty {
                        <p class="empty-hint">{{ 'vpcr.authoring.noAnchors' | t }}</p>
                      }
                      <generic-button variant="ghost" size="sm" (click)="addAnchor($index)">
                        {{ 'vpcr.authoring.addAnchor' | t }}
                      </generic-button>
                    </div>
                  </div>
                } @empty {
                  <p class="empty-hint">{{ 'vpcr.authoring.noFindings' | t }}</p>
                }
                <generic-button variant="ghost" size="sm" (click)="addExpectedFinding()">
                  {{ 'vpcr.authoring.addFinding' | t }}
                </generic-button>
              </div>
            </generic-card>
          </section>

          <!-- Preview Section -->
          @if (form().files.length > 0) {
            <section class="form-section">
              <generic-card>
                <h3>{{ 'vpcr.authoring.preview' | t }}</h3>
                <app-vpcr-diff-preview [files]="form().files" />
              </generic-card>
            </section>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .vpcr-authoring {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      padding: 1rem;
      max-width: 1400px;
      margin: 0 auto;
    }

    .authoring-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 2rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .header-content {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .header-actions {
      display: flex;
      gap: 1rem;
      align-items: center;
    }

    .loading-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      padding: 4rem 2rem;
      color: var(--tpi-text-secondary);
    }

    .authoring-form {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .form-section {
      width: 100%;
    }

    .pr-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 1rem;
      margin-bottom: 1rem;
    }

    .conventions-editor,
    .files-editor {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .convention-item,
    .file-item {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      padding: 0.75rem;
      background: var(--tpi-surface);
      border-radius: var(--tpi-radius-sm);
      border: 1px solid var(--tpi-border);
    }

    .file-item {
      flex-direction: column;
      align-items: stretch;
    }

    .file-path-input {
      width: 100%;
    }

    .file-content-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
      margin-top: 0.5rem;
    }

    .file-content-input {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .file-content-input label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-text-secondary);
      text-transform: uppercase;
    }

    .remove-btn {
      background: none;
      border: none;
      color: var(--tpi-danger);
      cursor: pointer;
      font-size: 1.25rem;
      line-height: 1;
      padding: 0.25rem;
    }

    .remove-btn:hover {
      opacity: 0.7;
    }

    .findings-editor {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .finding-item {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1rem;
      background: var(--tpi-surface);
      border-radius: var(--tpi-radius-sm);
      border: 1px solid var(--tpi-border);
    }

    .finding-header {
      display: flex;
      gap: 1rem;
      align-items: flex-start;
    }

    .finding-header generic-input,
    .finding-header generic-select {
      flex: 1;
      min-width: 0;
    }

    .remove-finding-btn,
    .remove-anchor-btn {
      background: none;
      border: none;
      color: var(--tpi-danger);
      cursor: pointer;
      font-size: 1.25rem;
      line-height: 1;
      padding: 0.25rem;
      align-self: flex-start;
    }

    .remove-finding-btn:hover,
    .remove-anchor-btn:hover {
      opacity: 0.7;
    }

    .finding-body {
      display: flex;
      gap: 1rem;
      margin-top: 0.5rem;
    }

    .finding-body generic-input,
    .finding-body generic-textarea {
      flex: 1;
      min-width: 0;
    }

    .anchors-editor {
      margin-top: 0.5rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--tpi-border);
    }

    .anchors-editor h4 {
      margin: 0 0 0.75rem 0;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .anchor-item {
      display: flex;
      gap: 0.5rem;
      align-items: flex-start;
      margin-bottom: 0.5rem;
    }

    .anchor-item generic-select,
    .anchor-item generic-input {
      flex: 1;
      min-width: 0;
    }

    .empty-hint {
      text-align: center;
      color: var(--tpi-text-secondary);
      font-style: italic;
      padding: 1rem;
    }

    /* Responsive */
    @media (max-width: 768px) {
      .authoring-header {
        flex-direction: column;
        align-items: stretch;
      }

      .header-actions {
        flex-wrap: wrap;
      }

      .pr-grid {
        grid-template-columns: 1fr;
      }

      .file-content-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VirtualPeerReviewAuthoringComponent {
  private readonly authoringService = inject(VpcrAuthoringService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nPort);

  readonly challengeId = input.required<string>();

  // State
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | undefined>(undefined);

  // Form state
  readonly form = signal<VpcrReviewChallengeRequest>({
    title: '',
    statement: '',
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
    language: '',
    contentLanguage: 'es',
    evaluationConfigRef: null,
    lockVersion: null,
    files: [],
    expectedFindings: [],
  });

  readonly challengeResponse = signal<VpcrReviewChallengeAuthoringResponse | undefined>(undefined);

  // Options
  readonly prStateOptions: GenericSelectOption[] = [
    { value: 'OPEN', label: 'Open' },
    { value: 'CLOSED', label: 'Closed' },
    { value: 'MERGED', label: 'Merged' },
    { value: 'DRAFT', label: 'Draft' },
  ];

  readonly severityOptions: GenericSelectOption[] = [
    { value: 'BLOCKER', label: 'Blocker' },
    { value: 'MAJOR', label: 'Major' },
    { value: 'MINOR', label: 'Minor' },
    { value: 'SUGGESTION', label: 'Suggestion' },
  ];

  readonly sideOptions: GenericSelectOption[] = [
    { value: 'OLD', label: 'Old' },
    { value: 'NEW', label: 'New' },
  ];

  constructor() {
    // Load existing content if available
    effect(() => {
      const id = this.challengeId();
      if (id) {
        this.loadContent(id);
      }
    });
  }

  readonly canSave = computed(() => {
    const f = this.form();
    return f.title.trim().length > 0 && f.statement.trim().length > 0;
  });

  readonly canPublish = computed(() => {
    const f = this.form();
    const hasFiles = f.files.length > 0 && f.files.some(file => file.path.trim().length > 0);
    return this.canSave() && hasFiles;
  });

  loadContent(challengeId: string): void {
    this.loading.set(true);
    this.error.set(undefined);

    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    this.authoringService.getAuthoring(challengeId).subscribe({
      next: (response: VpcrReviewChallengeAuthoringResponse | undefined) => {
        if (response) {
          this.challengeResponse.set(response);
          this.form.set(this.mapResponseToForm(response));
        }
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.error.set(err.message);
        this.loading.set(false);
      },
    });
  }

  saveDraft(): void {
    const id = this.challengeId();
    if (!id) return;

    this.saving.set(true);
    this.error.set(undefined);

    const request = this.prepareRequest();

    this.authoringService.saveDraft(id, request).subscribe({
      next: (response) => {
        this.challengeResponse.set(response);
        this.toast.success(this.i18n.t('vpcr.authoring.draftSaved'));
        this.saving.set(false);
      },
      error: (err: Error) => {
        this.error.set(err.message);
        this.toast.error(err.message);
        this.saving.set(false);
      },
    });
  }

  publish(): void {
    const id = this.challengeId();
    if (!id) return;

    this.saving.set(true);
    this.error.set(undefined);

    this.authoringService.markReady(id).subscribe({
      next: (response) => {
        this.challengeResponse.set(response);
        this.toast.success(this.i18n.t('vpcr.authoring.published'));
        this.saving.set(false);
      },
      error: (err: Error) => {
        this.error.set(err.message);
        this.toast.error(err.message);
        this.saving.set(false);
      },
    });
  }

  createNewDraft(): void {
    // Reset form to create a new draft from the published version
    this.form.set({
      ...this.form(),
      lockVersion: this.challengeResponse()?.lockVersion ?? null,
    });
    // The backend will create a new draft version
  }

  goBack(): void {
    void this.router.navigate(['/challenges']);
  }

  updateForm(patch: Partial<VpcrReviewChallengeRequest>): void {
    this.form.update(f => ({ ...f, ...patch }));
  }

  updatePullRequest(patch: Partial<VpcrPullRequest>): void {
    this.form.update(f => ({
      ...f,
      pullRequest: { ...f.pullRequest, ...patch },
    }));
  }

  updateConvention(index: number, value: string): void {
    this.form.update(f => {
      const conventions = [...f.conventions];
      conventions[index] = value;
      return { ...f, conventions };
    });
  }

  addConvention(): void {
    this.form.update(f => ({
      ...f,
      conventions: [...f.conventions, ''],
    }));
  }

  removeConvention(index: number): void {
    this.form.update(f => {
      const conventions = [...f.conventions];
      conventions.splice(index, 1);
      return { ...f, conventions };
    });
  }

  updateFilePath(index: number, value: string): void {
    this.form.update(f => {
      const files = f.files.map((file, i) =>
        i === index ? { ...file, path: value } : file
      );
      return { ...f, files };
    });
  }

  updateFileOriginalContent(index: number, value: string): void {
    this.form.update(f => {
      const files = f.files.map((file, i) =>
        i === index ? { ...file, originalContent: value } : file
      );
      return { ...f, files };
    });
  }

  updateFileModifiedContent(index: number, value: string): void {
    this.form.update(f => {
      const files = f.files.map((file, i) =>
        i === index ? { ...file, modifiedContent: value } : file
      );
      return { ...f, files };
    });
  }

  addFile(): void {
    this.form.update(f => ({
      ...f,
      files: [...f.files, { path: '', originalContent: '', modifiedContent: '' }],
    }));
  }

  removeFile(index: number): void {
    this.form.update(f => {
      const files = [...f.files];
      files.splice(index, 1);
      return { ...f, files };
    });
  }

  updateExpectedFinding(index: number, patch: Partial<VpcrExpectedFindingInput>): void {
    this.form.update(f => {
      const findings = [...(f.expectedFindings ?? [])];
      findings[index] = { ...findings[index], ...patch };
      return { ...f, expectedFindings: findings };
    });
  }

  addExpectedFinding(): void {
    this.form.update(f => ({
      ...f,
      expectedFindings: [
        ...(f.expectedFindings ?? []),
        { title: '', severity: null, filePath: '', anchors: [], explanation: '' },
      ],
    }));
  }

  removeExpectedFinding(index: number): void {
    this.form.update(f => {
      const findings = [...(f.expectedFindings ?? [])];
      findings.splice(index, 1);
      return { ...f, expectedFindings: findings };
    });
  }

  updateAnchor(findingIndex: number, anchorIndex: number, patch: Partial<VpcrExpectedFindingAnchorInput>): void {
    this.form.update(f => {
      const findings = [...(f.expectedFindings ?? [])];
      const anchors = [...(findings[findingIndex].anchors ?? [])];
      anchors[anchorIndex] = { ...anchors[anchorIndex], ...patch };
      findings[findingIndex] = { ...findings[findingIndex], anchors };
      return { ...f, expectedFindings: findings };
    });
  }

  addAnchor(findingIndex: number): void {
    this.form.update(f => {
      const findings = [...(f.expectedFindings ?? [])];
      const anchors = [...(findings[findingIndex].anchors ?? [])];
      anchors.push({ side: null, startLine: null, endLine: null, diffHash: null, fingerprint: null });
      findings[findingIndex] = { ...findings[findingIndex], anchors };
      return { ...f, expectedFindings: findings };
    });
  }

  removeAnchor(findingIndex: number, anchorIndex: number): void {
    this.form.update(f => {
      const findings = [...(f.expectedFindings ?? [])];
      const anchors = [...(findings[findingIndex].anchors ?? [])];
      anchors.splice(anchorIndex, 1);
      findings[findingIndex] = { ...findings[findingIndex], anchors };
      return { ...f, expectedFindings: findings };
    });
  }

  private prepareRequest(): VpcrReviewChallengeRequest {
    const f = this.form();
    return {
      title: f.title,
      statement: f.statement,
      pullRequest: f.pullRequest,
      conventions: f.conventions.filter(c => c.trim().length > 0),
      language: f.language,
      contentLanguage: f.contentLanguage,
      evaluationConfigRef: f.evaluationConfigRef,
      lockVersion: f.lockVersion,
      files: f.files.filter(file => file.path.trim().length > 0),
      expectedFindings: f.expectedFindings?.map(finding => ({
        title: finding.title ?? null,
        severity: finding.severity ?? null,
        filePath: finding.filePath ?? null,
        anchors: finding.anchors?.map(anchor => ({
          side: anchor.side ?? null,
          startLine: anchor.startLine ?? null,
          endLine: anchor.endLine ?? null,
          diffHash: null,
          fingerprint: null,
        })) ?? null,
        explanation: finding.explanation ?? null,
      })) ?? null,
    };
  }

  private mapResponseToForm(response: VpcrReviewChallengeAuthoringResponse): VpcrReviewChallengeRequest {
    return {
      title: response.title ?? '',
      statement: response.statement ?? '',
      pullRequest: response.pullRequest ?? {
        number: null,
        title: null,
        description: null,
        author: null,
        state: null,
        headBranch: null,
        baseBranch: null,
      },
      conventions: response.conventions ?? [],
      language: response.language ?? '',
      contentLanguage: response.contentLanguage ?? 'es',
      evaluationConfigRef: response.evaluationConfigRef ?? null,
      lockVersion: response.lockVersion ?? null,
      files: response.files ?? [],
      expectedFindings: response.expectedFindings?.map(finding => ({
        title: finding.title ?? null,
        severity: finding.severity ?? null,
        filePath: finding.filePath ?? null,
        anchors: finding.anchors?.map(anchor => ({
          side: anchor.side ?? null,
          startLine: anchor.startLine ?? null,
          endLine: anchor.endLine ?? null,
          diffHash: anchor.diffHash ?? null,
          fingerprint: anchor.fingerprint ?? null,
        })) ?? [],
        explanation: finding.explanation ?? null,
      })) ?? [],
    };
  }
}
