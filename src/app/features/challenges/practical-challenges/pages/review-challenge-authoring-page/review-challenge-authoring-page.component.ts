import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericInput,
  GenericPageLoading,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { errorBody } from '../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { generateUuidV4 } from '../../../../../core/utils/secure-random-uuid';
import { injectHeldNavigation } from '../../../data-access/held-navigation';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';
import { vpcrErrorKey } from '../../data-access/review-challenge-errors';
import { ReviewChallengeAuthoringService } from '../../data-access/review-challenge-authoring.service';
import {
  VPCR_CONTENT_LANGUAGES,
  VPCR_LANGUAGE,
  VPCR_MAX_FILES,
  VPCR_PR_STATES,
  VPCR_SEVERITIES,
  VpcrContentLanguage,
  VpcrContentStatusResponse,
  VpcrDiffFile,
  VpcrExpectedFindingDraft,
  VpcrFileInput,
  VpcrPrState,
  VpcrReviewChallengeAuthoringResponse,
  VpcrReviewChallengeRequest,
  VpcrSide,
  isVpcrFileChanged,
  isVpcrPrState,
  isVpcrSeverity,
  vpcrFileProblems,
  vpcrReadyProblems,
} from '../../data-access/review-challenge.models';
import {
  VpcrDiffLinePick,
  VpcrDiffSelection,
  VpcrDiffViewerComponent,
} from '../../ui/vpcr-diff-viewer/vpcr-diff-viewer.component';

const SAMPLE_FILES: readonly VpcrFileInput[] = [
  {
    path: 'src/main/java/ar/edu/utn/frc/tup/descuentos/DescuentoService.java',
    originalContent: `package ar.edu.utn.frc.tup.descuentos;

public class DescuentoService {
    public double calcularTotal(double precio) {
        return precio;
    }
}
`,
    modifiedContent: `package ar.edu.utn.frc.tup.descuentos;

public class DescuentoService {
    public double calcularTotal(double precio) {
        // Se aplica siempre el 10 % sin validar el monto.
        return precio * 0.9;
    }
}
`,
  },
  {
    path: 'src/test/java/ar/edu/utn/frc/tup/descuentos/DescuentoServiceTest.java',
    originalContent: null,
    modifiedContent: `package ar.edu.utn.frc.tup.descuentos;

import static org.junit.jupiter.api.Assertions.assertEquals;
import org.junit.jupiter.api.Test;

class DescuentoServiceTest {
    @Test
    void noAplicaDescuentoBajoElMinimo() {
        assertEquals(100.0, new DescuentoService().calcularTotal(100.0));
    }
}
`,
  },
];

/** Dedicated private authoring screen for a virtual peer code review challenge. */
@Component({
  selector: 'app-review-challenge-authoring-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericInput,
    GenericPageLoading,
    GenericSelect,
    GenericTextarea,
    TPipe,
    VpcrDiffViewerComponent,
  ],
  template: `
    @if (loading()) {
      <generic-page-loading [title]="'vpcr.loadingContent' | t" [loading]="true" />
    } @else {
      <main class="page">
        <header class="page-header">
          <div>
            <h1>{{ 'vpcr.authoring.title' | t }}</h1>
            <div class="status-line">
              <generic-badge [tone]="statusTone()">{{ statusText() | t }}</generic-badge>
              @if (versionNumber() !== null) {
                <span class="muted">{{ 'vpcr.version' | t }} {{ versionNumber() }}</span>
              }
              @if (contentHash()) {
                <span class="muted hash">{{ contentHash() }}</span>
              }
            </div>
          </div>
          <div class="page-actions">
            <generic-button variant="ghost" size="sm" (click)="back()">
              {{ 'common.actions.back' | t }}
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              (click)="loadExample()"
              [disabled]="!canWrite()"
            >
              {{ 'vpcr.authoring.loadExample' | t }}
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              (click)="preview()"
              [disabled]="!canWrite() || previewing()"
            >
              {{ 'vpcr.authoring.preview' | t }}
            </generic-button>
            <generic-button
              variant="primary"
              size="sm"
              (click)="saveDraft()"
              [disabled]="!canWrite() || saving()"
            >
              {{ 'common.actions.save' | t }}
            </generic-button>
            <generic-button
              variant="success"
              size="sm"
              (click)="markReady()"
              [disabled]="!canWrite() || markingReady()"
            >
              {{ 'vpcr.markReady' | t }}
            </generic-button>
          </div>
        </header>

        @if (missingContent()) {
          <generic-callout tone="info" [title]="'vpcr.authoring.noContentTitle' | t">
            {{ 'vpcr.authoring.noContentBody' | t }}
          </generic-callout>
        }
        @if (loadError(); as message) {
          <generic-callout tone="danger" [title]="'vpcr.errorLoadingTitle' | t">
            <p>{{ message }}</p>
            <generic-button action variant="ghost" size="sm" (click)="reload()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          </generic-callout>
        }
        @if (message(); as text) {
          <generic-callout [tone]="messageTone()" [title]="'vpcr.authoring.messageTitle' | t">
            {{ text }}
          </generic-callout>
        }
        @if (problemKeys().length) {
          <generic-callout tone="danger" [title]="'vpcr.authoring.problemsTitle' | t">
            <ul class="problem-list">
              @for (problem of problemKeys(); track problem) {
                <li>{{ problem | t }}</li>
              }
            </ul>
          </generic-callout>
        }

        <section class="section">
          <h2>{{ 'vpcr.authoring.basicInfo' | t }}</h2>
          <div class="grid two">
            <generic-input
              [label]="'vpcr.authoring.titleLabel' | t"
              [value]="title()"
              (valueChange)="setTitle($event)"
              [disabled]="!canWrite()"
            />
            <generic-input
              [label]="'vpcr.authoring.languageLabel' | t"
              [value]="VPCR_LANGUAGE"
              [disabled]="true"
            />
            <generic-select
              [label]="'vpcr.authoring.contentLanguageLabel' | t"
              [options]="contentLanguageOptions"
              [value]="contentLanguage()"
              (valueChange)="setContentLanguage($event)"
              [disabled]="!canWrite()"
            />
            <generic-input
              [label]="'vpcr.authoring.evaluationConfigRef' | t"
              [value]="evaluationConfigRef()"
              (valueChange)="setEvaluationConfigRef($event)"
              [disabled]="!canWrite()"
            />
          </div>
          <generic-textarea
            [label]="'vpcr.authoring.statementLabel' | t"
            [value]="statement()"
            (valueChange)="setStatement($event)"
            [rows]="6"
            [disabled]="!canWrite()"
          />
          <generic-textarea
            [label]="'vpcr.authoring.conventionsLabel' | t"
            [hint]="'vpcr.authoring.conventionsHint' | t"
            [value]="conventionsText()"
            (valueChange)="setConventions($event)"
            [rows]="4"
            [disabled]="!canWrite()"
          />
        </section>

        <section class="section">
          <h2>{{ 'vpcr.pullRequest' | t }}</h2>
          <div class="grid three">
            <generic-input
              [label]="'vpcr.prNumber' | t"
              type="number"
              [value]="prNumber()"
              (valueChange)="setPrNumber($event)"
              [disabled]="!canWrite()"
            />
            <generic-input
              [label]="'vpcr.prTitle' | t"
              [value]="prTitle()"
              (valueChange)="setPrTitle($event)"
              [disabled]="!canWrite()"
            />
            <generic-input
              [label]="'vpcr.prAuthor' | t"
              [value]="prAuthor()"
              (valueChange)="setPrAuthor($event)"
              [disabled]="!canWrite()"
            />
            <generic-select
              [label]="'vpcr.prStateLabel' | t"
              [options]="prStateOptions"
              [value]="prState()"
              (valueChange)="setPrState($event)"
              [disabled]="!canWrite()"
            />
            <generic-input
              [label]="'vpcr.headBranch' | t"
              [value]="headBranch()"
              (valueChange)="setHeadBranch($event)"
              [disabled]="!canWrite()"
            />
            <generic-input
              [label]="'vpcr.baseBranch' | t"
              [value]="baseBranch()"
              (valueChange)="setBaseBranch($event)"
              [disabled]="!canWrite()"
            />
          </div>
          <generic-textarea
            [label]="'vpcr.prDescription' | t"
            [value]="prDescription()"
            (valueChange)="setPrDescription($event)"
            [rows]="3"
            [disabled]="!canWrite()"
          />
        </section>

        <section class="section">
          <div class="section-heading">
            <h2>{{ 'vpcr.files' | t }}</h2>
            <generic-button
              variant="secondary"
              size="sm"
              (click)="addFile()"
              [disabled]="!canWrite() || files().length >= maxFiles"
            >
              {{ 'vpcr.authoring.addFile' | t }}
            </generic-button>
          </div>
          <p class="muted">{{ 'vpcr.authoring.filesHint' | t }}</p>
          @for (file of files(); track $index; let index = $index) {
            <article class="card">
              <div class="card-heading">
                <strong>{{ file.path || ('vpcr.untitled' | t) }}</strong>
                @if (fileWarning(file); as warning) {
                  <span class="warning">{{ warning | t }}</span>
                }
                <generic-button
                  variant="ghost"
                  size="sm"
                  (click)="removeFile(index)"
                  [disabled]="!canWrite()"
                >
                  {{ 'common.actions.delete' | t }}
                </generic-button>
              </div>
              <generic-input
                [label]="'vpcr.authoring.filePath' | t"
                [value]="file.path"
                (valueChange)="updateFilePath(index, $event)"
                [disabled]="!canWrite()"
              />
              <div class="grid two">
                <generic-textarea
                  [label]="'vpcr.authoring.originalContent' | t"
                  [value]="file.originalContent ?? ''"
                  (valueChange)="updateFileOriginal(index, $event)"
                  [rows]="8"
                  [disabled]="!canWrite()"
                />
                <generic-textarea
                  [label]="'vpcr.authoring.modifiedContent' | t"
                  [value]="file.modifiedContent ?? ''"
                  (valueChange)="updateFileModified(index, $event)"
                  [rows]="8"
                  [disabled]="!canWrite()"
                />
              </div>
            </article>
          } @empty {
            <generic-callout tone="info" [title]="'vpcr.authoring.noFiles' | t">
              {{ 'vpcr.authoring.noFilesHint' | t }}
            </generic-callout>
          }
        </section>

        <section class="section">
          <div class="section-heading">
            <h2>{{ 'vpcr.expectedFindings' | t }}</h2>
            <generic-button
              variant="secondary"
              size="sm"
              (click)="addFinding()"
              [disabled]="!canWrite()"
            >
              {{ 'vpcr.authoring.addFinding' | t }}
            </generic-button>
          </div>
          <p class="muted">{{ 'vpcr.authoring.findingsHint' | t }}</p>
          @for (finding of findings(); track finding.id; let index = $index) {
            <article class="card">
              <div class="card-heading">
                <strong>{{ finding.title || ('vpcr.untitled' | t) }}</strong>
                <generic-button
                  variant="ghost"
                  size="sm"
                  (click)="removeFinding(index)"
                  [disabled]="!canWrite()"
                >
                  {{ 'common.actions.delete' | t }}
                </generic-button>
              </div>
              <div class="grid three">
                <generic-input
                  [label]="'vpcr.authoring.findingTitle' | t"
                  [value]="finding.title"
                  (valueChange)="updateFinding(index, { title: $event })"
                  [disabled]="!canWrite()"
                />
                <generic-select
                  [label]="'vpcr.severity' | t"
                  [options]="severityOptions"
                  [value]="finding.severity"
                  (valueChange)="updateFindingSeverity(index, $event)"
                  [disabled]="!canWrite()"
                />
                <generic-select
                  [label]="'vpcr.file' | t"
                  [options]="fileOptions()"
                  [value]="finding.filePath"
                  (valueChange)="updateFinding(index, { filePath: $event })"
                  [disabled]="!canWrite()"
                />
              </div>
              <generic-textarea
                [label]="'vpcr.authoring.findingExplanation' | t"
                [value]="finding.explanation"
                (valueChange)="updateFinding(index, { explanation: $event })"
                [rows]="2"
                [disabled]="!canWrite()"
              />
              <div class="anchors">
                @for (anchor of finding.anchors; track $index) {
                  <span class="anchor-chip">
                    {{ finding.filePath }}:{{ anchor.startLine }}-{{ anchor.endLine }} [{{
                      anchor.side
                    }}]
                  </span>
                } @empty {
                  <span class="muted">{{ 'vpcr.authoring.noAnchors' | t }}</span>
                }
              </div>
            </article>
          } @empty {
            <generic-callout tone="info" [title]="'vpcr.authoring.noFindings' | t">
              {{ 'vpcr.authoring.noFindingsHint' | t }}
            </generic-callout>
          }
        </section>

        <section class="section">
          <h2>{{ 'vpcr.authoring.preview' | t }}</h2>
          @if (previewStale()) {
            <generic-callout tone="warning" [title]="'vpcr.authoring.previewStale' | t">
              {{ 'vpcr.authoring.previewStaleHint' | t }}
            </generic-callout>
          }
          @if (previewWarnings().length) {
            <generic-callout tone="warning" [title]="'vpcr.authoring.warnings' | t">
              <ul>
                @for (warning of previewWarnings(); track warning) {
                  <li>{{ warning }}</li>
                }
              </ul>
            </generic-callout>
          }
          @if (previewFiles().length) {
            <app-vpcr-diff-viewer
              [files]="previewFiles()"
              [interactive]="canWrite()"
              [selection]="anchorSelection()"
              (linePicked)="pickLine($event)"
            />
            @if (findings().length) {
              <div class="anchor-builder">
                <h3>{{ 'vpcr.authoring.anchorTitle' | t }}</h3>
                <div class="grid three">
                  <generic-select
                    [label]="'vpcr.expectedFindings' | t"
                    [options]="findingOptions()"
                    [value]="anchorFindingId()"
                    (valueChange)="anchorFindingId.set($event)"
                  />
                  <generic-select
                    [label]="'vpcr.side' | t"
                    [options]="sideOptions"
                    [value]="anchorSide()"
                    (valueChange)="setAnchorSide($event)"
                  />
                  <div class="anchor-range">
                    @if (anchorSelection(); as selection) {
                      {{ selection.filePath }}:{{ selection.startLine }}-{{ selection.endLine }} [{{
                        selection.side
                      }}]
                    } @else {
                      {{ 'vpcr.authoring.anchorHint' | t }}
                    }
                  </div>
                </div>
                <generic-button
                  variant="secondary"
                  size="sm"
                  (click)="attachAnchor()"
                  [disabled]="!canWrite()"
                >
                  {{ 'vpcr.authoring.attachAnchor' | t }}
                </generic-button>
              </div>
            }
          } @else {
            <generic-callout tone="info" [title]="'vpcr.authoring.noPreview' | t">
              {{ 'vpcr.authoring.previewHint' | t }}
            </generic-callout>
          }
        </section>

        @if (pendingLeave()) {
          <generic-confirm-modal
            destructive
            [open]="true"
            [title]="'vpcr.authoring.unsavedTitle' | t"
            [message]="'vpcr.authoring.unsavedMessage' | t"
            [confirmLabel]="'vpcr.authoring.leave' | t"
            [cancelLabel]="'vpcr.authoring.stay' | t"
            (confirmed)="confirmLeave()"
            (cancelled)="cancelLeave()"
          />
        }
      </main>
    }
  `,
  styles: `
    .page {
      max-width: 78rem;
      margin: 0 auto;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .page-header,
    .section-heading,
    .card-heading {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .page-header h1,
    .section h2 {
      margin: 0;
    }
    .page-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .status-line {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-top: 0.5rem;
      flex-wrap: wrap;
    }
    .section {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .grid {
      display: grid;
      gap: 0.75rem;
    }
    .two {
      grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    }
    .three {
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    }
    .card {
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-card);
      background: var(--bg-surface);
      padding: 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .muted {
      color: var(--text-secondary);
      font-size: var(--fs-sm);
    }
    .hash {
      font-family: var(--font-mono);
      overflow-wrap: anywhere;
    }
    .warning {
      color: var(--accent-warning);
      font-size: var(--fs-sm);
    }
    .problem-list {
      margin: 0;
      padding-left: 1.25rem;
    }
    .anchors {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .anchor-chip,
    .anchor-range {
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-card);
      background: var(--bg-surface-alt);
      padding: 0.35rem 0.5rem;
      font-family: var(--font-mono);
      font-size: var(--fs-sm);
    }
    .anchor-builder {
      border-top: 1px solid var(--border-subtle);
      padding-top: 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .anchor-range {
      align-self: end;
      min-height: 2.5rem;
      display: flex;
      align-items: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewChallengeAuthoringPageComponent {
  protected readonly VPCR_LANGUAGE = VPCR_LANGUAGE;
  protected readonly maxFiles = VPCR_MAX_FILES;

  private readonly authoringService = inject(ReviewChallengeAuthoringService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly leave = injectHeldNavigation();

  readonly challengeId = this.route.snapshot.paramMap.get('challengeId') ?? '';
  readonly authoring = this.authoringService.getAuthoring(this.challengeId);
  readonly contentStatus = this.authoringService.contentStatus(this.challengeId);

  readonly title = signal('');
  readonly statement = signal('');
  readonly contentLanguage = signal<VpcrContentLanguage>('es');
  readonly evaluationConfigRef = signal('');
  readonly conventionsText = signal('');
  readonly prNumber = signal('');
  readonly prTitle = signal('');
  readonly prDescription = signal('');
  readonly prAuthor = signal('');
  readonly prState = signal<VpcrPrState>('OPEN');
  readonly headBranch = signal('');
  readonly baseBranch = signal('');
  readonly files = signal<readonly VpcrFileInput[]>([]);
  readonly findings = signal<readonly VpcrExpectedFindingDraft[]>([]);

  readonly previewFiles = signal<readonly VpcrDiffFile[]>([]);
  readonly previewWarnings = signal<readonly string[]>([]);
  readonly previewStale = signal(false);
  readonly hasCurrentPreview = signal(false);
  readonly anchorSide = signal<VpcrSide>('NEW');
  readonly anchorFindingId = signal('');
  readonly anchorSelection = signal<VpcrDiffSelection | null>(null);

  readonly lockVersion = signal<number | null>(null);
  readonly versionNumber = signal<number | null>(null);
  readonly contentStatusValue = signal<VpcrContentStatusResponse | null>(null);
  readonly contentHash = signal<string | null>(null);
  readonly saving = signal(false);
  readonly previewing = signal(false);
  readonly markingReady = signal(false);
  readonly message = signal<string | null>(null);
  readonly messageTone = signal<'info' | 'success' | 'warning' | 'danger'>('info');
  readonly problemKeys = signal<readonly string[]>([]);
  readonly dirty = signal(false);
  readonly pendingLeave = this.leave.pending;

  readonly canWrite = computed(() => this.permissions.can('authorChallenges'));
  readonly loading = computed(
    () => this.authoring.isLoading() && !this.authoring.hasValue() && !this.missingContent(),
  );
  readonly missingContent = computed(() => httpStatusOf(this.authoring.error()) === 404);
  readonly loadError = computed(() => {
    const error = this.authoring.error();
    return error ? this.describeError(error, 'vpcr.errors.load') : null;
  });
  readonly statusText = computed(() => {
    if (this.contentStatusValue()?.contentReady) return 'vpcr.statusReady';
    if (this.missingContent()) return 'vpcr.statusEmpty';
    return 'vpcr.statusDraft';
  });
  readonly statusTone = computed<'success' | 'primary' | 'neutral'>(() =>
    this.contentStatusValue()?.contentReady ? 'success' : 'primary',
  );
  readonly fileOptions = computed<GenericSelectOption[]>(() =>
    this.files()
      .filter(file => file.path.trim())
      .map(file => ({ value: file.path, label: file.path })),
  );
  readonly findingOptions = computed<GenericSelectOption[]>(() =>
    this.findings().map(finding => ({
      value: finding.id,
      label: finding.title || this.i18n.t('vpcr.untitled'),
    })),
  );

  protected readonly contentLanguageOptions: GenericSelectOption[] = VPCR_CONTENT_LANGUAGES.map(
    language => ({
      value: language,
      label: this.i18n.t(`vpcr.contentLanguage.${language}`),
    }),
  );
  protected readonly prStateOptions: GenericSelectOption[] = VPCR_PR_STATES.map(state => ({
    value: state,
    label: this.i18n.t(`vpcr.prState.${state}`),
  }));
  protected readonly severityOptions: GenericSelectOption[] = VPCR_SEVERITIES.map(severity => ({
    value: severity,
    label: this.i18n.t(`vpcr.severity${this.capitalize(severity)}`),
  }));
  protected readonly sideOptions: GenericSelectOption[] = [
    { value: 'OLD', label: this.i18n.t('vpcr.sideOld') },
    { value: 'NEW', label: this.i18n.t('vpcr.sideNew') },
  ];

  private seededKey = '';
  private preserveLocalOnNextSeed = false;

  constructor() {
    effect(() => {
      const response = this.authoring.hasValue() ? this.authoring.value() : undefined;
      if (!response) return;
      const key = `${response.contentVersionId ?? ''}:${response.lockVersion ?? ''}`;
      if (this.seededKey === key) return;
      this.seededKey = key;
      this.adopt(response, !this.preserveLocalOnNextSeed);
      this.preserveLocalOnNextSeed = false;
    });
    effect(() => {
      const status = this.contentStatus.hasValue() ? this.contentStatus.value() : undefined;
      if (status) this.contentStatusValue.set(status);
      else if (httpStatusOf(this.contentStatus.error()) === 404) this.contentStatusValue.set(null);
    });
  }

  protected setTitle(value: string): void {
    this.title.set(value);
    this.touch();
  }

  protected setStatement(value: string): void {
    this.statement.set(value);
    this.touch();
  }

  protected setContentLanguage(value: string): void {
    if (value === 'es' || value === 'en') {
      this.contentLanguage.set(value);
      this.touch();
    }
  }

  protected setEvaluationConfigRef(value: string): void {
    this.evaluationConfigRef.set(value);
    this.touch();
  }

  protected setConventions(value: string): void {
    this.conventionsText.set(value);
    this.touch();
  }

  protected setPrNumber(value: string): void {
    this.prNumber.set(value);
    this.touch();
  }

  protected setPrTitle(value: string): void {
    this.prTitle.set(value);
    this.touch();
  }

  protected setPrDescription(value: string): void {
    this.prDescription.set(value);
    this.touch();
  }

  protected setPrAuthor(value: string): void {
    this.prAuthor.set(value);
    this.touch();
  }

  protected setPrState(value: string): void {
    if (isVpcrPrState(value)) {
      this.prState.set(value);
      this.touch();
    }
  }

  protected setHeadBranch(value: string): void {
    this.headBranch.set(value);
    this.touch();
  }

  protected setBaseBranch(value: string): void {
    this.baseBranch.set(value);
    this.touch();
  }

  protected updateFilePath(index: number, value: string): void {
    this.files.update(files =>
      files.map((file, current) => (current === index ? { ...file, path: value } : file)),
    );
    this.touch();
  }

  protected updateFileOriginal(index: number, value: string): void {
    this.files.update(files =>
      files.map((file, current) =>
        current === index ? { ...file, originalContent: value === '' ? null : value } : file,
      ),
    );
    this.touch();
  }

  protected updateFileModified(index: number, value: string): void {
    this.files.update(files =>
      files.map((file, current) =>
        current === index ? { ...file, modifiedContent: value === '' ? null : value } : file,
      ),
    );
    this.touch();
  }

  protected addFile(): void {
    if (this.files().length >= VPCR_MAX_FILES) {
      this.showProblems(['vpcr.validation.filesLimit']);
      return;
    }
    const index = this.files().length + 1;
    this.files.update(files => [
      ...files,
      {
        path: `src/main/java/Example${index}.java`,
        originalContent: '',
        modifiedContent: '',
      },
    ]);
    this.touch();
  }

  protected removeFile(index: number): void {
    this.files.update(files => files.filter((_, current) => current !== index));
    this.touch();
  }

  protected fileWarning(file: VpcrFileInput): string | null {
    return file.path && !isVpcrFileChanged(file) ? 'vpcr.validation.fileNoChange' : null;
  }

  protected addFinding(): void {
    const filePath = this.files().find(file => file.path.trim())?.path ?? '';
    this.findings.update(findings => [
      ...findings,
      {
        id: generateUuidV4(),
        title: '',
        severity: 'MAJOR',
        filePath,
        explanation: '',
        anchors: [],
      },
    ]);
    this.touch();
  }

  protected updateFinding(index: number, patch: Partial<VpcrExpectedFindingDraft>): void {
    this.findings.update(findings =>
      findings.map((finding, current) => (current === index ? { ...finding, ...patch } : finding)),
    );
    this.touch();
  }

  protected updateFindingSeverity(index: number, value: string): void {
    if (isVpcrSeverity(value)) this.updateFinding(index, { severity: value });
  }

  protected removeFinding(index: number): void {
    const removed = this.findings()[index];
    this.findings.update(findings => findings.filter((_, current) => current !== index));
    if (removed?.id === this.anchorFindingId()) this.anchorFindingId.set('');
    this.touch();
  }

  protected loadExample(): void {
    // i18n-exempt: sample data loaded into the authoring form, not UI copy.
    this.title.set('Revisión de código: descuentos');
    this.statement.set(
      // i18n-exempt: sample data loaded into the authoring form, not UI copy.
      'Revisá el cambio del servicio de descuentos. Identificá los problemas de negocio, dejá comentarios anclados en el diff y elegí una decisión.',
    );
    this.contentLanguage.set('es');
    this.evaluationConfigRef.set('');
    // i18n-exempt: sample authoring data, not UI copy.
    this.conventionsText.set(
      // i18n-exempt: sample authoring data, not UI copy.
      'Los descuentos deben respetar el monto mínimo definido.\nUn comentario debe explicar el impacto y proponer una corrección.',
    );
    this.prNumber.set('42');
    this.prTitle.set('Aplicar descuento en el total');
    // i18n-exempt: sample authoring data, not UI copy.
    this.prDescription.set('Se agrega el cálculo de descuento al servicio de totales.');
    this.prAuthor.set('ana.dev');
    this.prState.set('OPEN');
    this.headBranch.set('feature/descuentos');
    this.baseBranch.set('develop');
    this.files.set(SAMPLE_FILES);
    this.findings.set([
      {
        id: generateUuidV4(),
        // i18n-exempt: sample authoring data, not UI copy.
        title: 'El descuento se aplica sin validar el monto mínimo',
        severity: 'MAJOR',
        filePath: SAMPLE_FILES[0].path,
        // i18n-exempt: sample authoring data, not UI copy.
        explanation: 'La regla de negocio exige no descontar por debajo del mínimo configurado.',
        anchors: [],
      },
      {
        id: generateUuidV4(),
        // i18n-exempt: sample authoring data, not UI copy.
        title: 'Falta una prueba para el límite del descuento',
        severity: 'SUGGESTION',
        filePath: SAMPLE_FILES[1].path,
        explanation: 'La prueba nueva cubre solo el caso sin descuento.',
        anchors: [],
      },
    ]);
    this.previewFiles.set([]);
    this.previewWarnings.set([]);
    this.previewStale.set(false);
    this.hasCurrentPreview.set(false);
    this.anchorSelection.set(null);
    this.anchorFindingId.set('');
    this.markDirty();
    this.showMessage('vpcr.authoring.exampleLoaded', 'info');
  }

  protected preview(): void {
    const problems = vpcrFileProblems(this.files());
    if (problems.length) {
      this.showProblems(problems.map(problem => problem.message));
      return;
    }
    if (!this.files().some(isVpcrFileChanged)) {
      this.showProblems(['vpcr.validation.fileChangeRequired']);
      return;
    }
    this.previewing.set(true);
    this.problemKeys.set([]);
    this.authoringService
      .preview(this.challengeId, this.request())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.previewing.set(false)),
      )
      .subscribe({
        next: response => {
          this.previewFiles.set(response.files);
          this.previewWarnings.set(response.warnings);
          this.previewStale.set(false);
          this.hasCurrentPreview.set(true);
          this.anchorSelection.set(null);
          this.showMessage('vpcr.authoring.previewReady', 'success');
        },
        error: (error: unknown) => this.showError(error, 'vpcr.errors.preview'),
      });
  }

  protected pickLine(pick: VpcrDiffLinePick): void {
    const side = this.anchorSide();
    const number = side === 'OLD' ? pick.oldLine : pick.newLine;
    if (number === null) return;
    const current = this.anchorSelection();
    if (current?.filePath !== pick.filePath || current.side !== side) {
      this.anchorSelection.set({
        filePath: pick.filePath,
        side,
        startLine: number,
        endLine: number,
      });
      return;
    }
    this.anchorSelection.set({
      ...current,
      startLine: Math.min(current.startLine, number),
      endLine: Math.max(current.endLine, number),
    });
  }

  protected setAnchorSide(value: string): void {
    if (value === 'OLD' || value === 'NEW') {
      this.anchorSide.set(value);
      this.anchorSelection.set(null);
    }
  }

  protected attachAnchor(): void {
    const selection = this.anchorSelection();
    const findingId = this.anchorFindingId();
    if (!selection || !findingId) {
      this.showProblems(['vpcr.validation.anchorRequired']);
      return;
    }
    const finding = this.findings().find(item => item.id === findingId);
    if (finding?.filePath !== selection.filePath) {
      this.showProblems(['vpcr.validation.anchorFileRequired']);
      return;
    }
    this.authoringService
      .anchorPreview(this.challengeId, {
        content: this.request(),
        anchor: {
          filePath: selection.filePath,
          side: selection.side,
          startLine: selection.startLine,
          endLine: selection.endLine,
        },
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          if (!response.valid || !response.fingerprint) {
            this.showProblems(['vpcr.errors.anchor']);
            return;
          }
          const anchor = {
            side: selection.side,
            startLine: selection.startLine,
            endLine: selection.endLine,
            diffHash: response.diffHash,
            fingerprint: response.fingerprint,
          };
          this.findings.update(findings =>
            findings.map(item => {
              if (item.id !== findingId) return item;
              const duplicate = item.anchors.some(
                current =>
                  current.side === anchor.side &&
                  current.startLine === anchor.startLine &&
                  current.endLine === anchor.endLine,
              );
              return duplicate ? item : { ...item, anchors: [...item.anchors, anchor] };
            }),
          );
          this.anchorSelection.set(null);
          this.markDirty();
          this.showMessage('vpcr.authoring.anchorAdded', 'success');
        },
        error: (error: unknown) => this.showError(error, 'vpcr.errors.anchor'),
      });
  }

  protected saveDraft(): void {
    if (!this.canWrite() || this.saving()) return;
    const problems = vpcrFileProblems(this.files());
    if (problems.length) {
      this.showProblems(problems.map(problem => problem.message));
      return;
    }
    this.saving.set(true);
    this.problemKeys.set([]);
    this.authoringService
      .saveDraft(this.challengeId, this.request())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: response => {
          this.adopt(response, false);
          this.dirty.set(false);
          this.showMessage('vpcr.authoring.draftSaved', 'success');
          this.authoring.reload();
          this.contentStatus.reload();
        },
        error: (error: unknown) => {
          if (httpStatusOf(error) === 409) {
            this.preserveLocalOnNextSeed = true;
            this.authoring.reload();
            this.showMessage('vpcr.errors.conflict', 'danger');
            return;
          }
          this.showError(error, 'vpcr.errors.save');
        },
      });
  }

  protected markReady(): void {
    if (!this.canWrite() || this.markingReady()) return;
    const problems = vpcrReadyProblems(this.files(), this.findings(), this.hasCurrentPreview());
    if (problems.length) {
      this.showProblems(problems);
      return;
    }
    this.markingReady.set(true);
    this.problemKeys.set([]);
    this.authoringService
      .markReady(this.challengeId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.markingReady.set(false)),
      )
      .subscribe({
        next: response => {
          this.adopt(response, false);
          this.dirty.set(false);
          this.showMessage('vpcr.authoring.published', 'success');
          this.contentStatus.reload();
        },
        error: (error: unknown) => this.showError(error, 'vpcr.errors.ready'),
      });
  }

  protected reload(): void {
    this.authoring.reload();
    this.contentStatus.reload();
  }

  protected back(): void {
    const context = readChallengeAuthoringContext(this.route.snapshot.queryParamMap);
    const target = context.returnUrl ?? '/courses';
    void this.leave.runUnguarded(() => this.router.navigateByUrl(target));
  }

  canLeave(targetUrl: string): boolean {
    if (this.leave.isBypassed() || !this.dirty()) return true;
    return !this.leave.hold(targetUrl);
  }

  confirmLeave(): void {
    this.leave.confirm();
  }

  cancelLeave(): void {
    this.leave.cancel();
  }

  private touch(): void {
    this.markDirty();
    this.invalidatePreview();
  }

  private markDirty(): void {
    this.dirty.set(true);
    this.message.set(null);
  }

  private invalidatePreview(): void {
    if (this.previewFiles().length) this.previewStale.set(true);
    this.hasCurrentPreview.set(false);
    this.anchorSelection.set(null);
  }

  private request(): VpcrReviewChallengeRequest {
    return {
      title: this.title().trim() || null,
      statement: this.statement().trim() || null,
      pullRequest: {
        number: this.prNumber().trim() ? Number(this.prNumber()) : null,
        title: this.prTitle().trim() || null,
        description: this.prDescription().trim() || null,
        author: this.prAuthor().trim() || null,
        state: this.prState(),
        headBranch: this.headBranch().trim() || null,
        baseBranch: this.baseBranch().trim() || null,
      },
      conventions: this.conventionsText()
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean),
      language: VPCR_LANGUAGE,
      contentLanguage: this.contentLanguage(),
      evaluationConfigRef: this.evaluationConfigRef().trim() || null,
      lockVersion: this.lockVersion(),
      files: this.files(),
      expectedFindings: this.findings().map(finding => ({
        title: finding.title.trim(),
        severity: finding.severity,
        filePath: finding.filePath,
        anchors: finding.anchors,
        explanation: finding.explanation.trim() || null,
      })),
    };
  }

  private adopt(response: VpcrReviewChallengeAuthoringResponse, overwrite: boolean): void {
    this.lockVersion.set(response.lockVersion);
    this.versionNumber.set(response.versionNumber);
    this.contentHash.set(response.contentHash);
    this.contentStatusValue.set({
      contentReady: response.status === 'READY',
      versionNumber: response.status === 'READY' ? response.versionNumber : null,
    });
    if (!overwrite) return;
    this.title.set(response.title ?? '');
    this.statement.set(response.statement ?? '');
    this.contentLanguage.set(response.contentLanguage ?? 'es');
    this.evaluationConfigRef.set(response.evaluationConfigRef ?? '');
    this.conventionsText.set(response.conventions.join('\n'));
    this.prNumber.set(
      response.pullRequest?.number === null || response.pullRequest?.number === undefined
        ? ''
        : String(response.pullRequest.number),
    );
    this.prTitle.set(response.pullRequest?.title ?? '');
    this.prDescription.set(response.pullRequest?.description ?? '');
    this.prAuthor.set(response.pullRequest?.author ?? '');
    this.prState.set(response.pullRequest?.state ?? 'OPEN');
    this.headBranch.set(response.pullRequest?.headBranch ?? '');
    this.baseBranch.set(response.pullRequest?.baseBranch ?? '');
    this.files.set(response.files);
    this.findings.set(
      response.expectedFindings.map(finding => ({
        id: generateUuidV4(),
        title: finding.title ?? '',
        severity: finding.severity ?? 'MAJOR',
        filePath: finding.filePath ?? '',
        explanation: finding.explanation ?? '',
        anchors: finding.anchors
          .filter(
            anchor =>
              anchor.side !== null &&
              anchor.startLine !== null &&
              anchor.endLine !== null &&
              anchor.diffHash !== null &&
              anchor.fingerprint !== null,
          )
          .map(anchor => ({
            side: anchor.side!,
            startLine: anchor.startLine!,
            endLine: anchor.endLine!,
            diffHash: anchor.diffHash!,
            fingerprint: anchor.fingerprint!,
          })),
      })),
    );
    this.dirty.set(false);
  }

  private showMessage(key: string, tone: 'info' | 'success' | 'warning' | 'danger'): void {
    this.message.set(this.i18n.t(key));
    this.messageTone.set(tone);
  }

  private showProblems(keys: readonly string[]): void {
    this.problemKeys.set([...new Set(keys)]);
    this.message.set(this.i18n.t('vpcr.authoring.fixProblems'));
    this.messageTone.set('danger');
  }

  private showError(error: unknown, fallbackKey: string): void {
    const problems = this.problemsFromError(error);
    if (problems.length) {
      this.showProblems(problems);
      return;
    }
    this.message.set(this.describeError(error, fallbackKey));
    this.messageTone.set('danger');
  }

  private describeError(error: unknown, fallbackKey: string): string {
    return this.i18n.t(vpcrErrorKey(error, fallbackKey));
  }

  private problemsFromError(error: unknown): readonly string[] {
    const body = errorBody(error);
    const raw = body?.['problems'];
    return Array.isArray(raw) && raw.length ? ['vpcr.errors.validation'] : [];
  }

  private capitalize(value: string): string {
    return value.charAt(0) + value.slice(1).toLowerCase();
  }
}
