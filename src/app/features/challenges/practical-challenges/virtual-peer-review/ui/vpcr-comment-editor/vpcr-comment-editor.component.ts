import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { TPipe } from '../../../../../core/i18n';
import { I18nPort } from '../../../../../core/i18n';
import {
  GenericButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
  GenericModal,
} from '@2026-p4-fe/ui';

import {
  VpcrSide,
  VpcrTargetType,
  VpcrSeverity,
  VpcrBranchRole,
  VpcrPrPart,
  VpcrCommentDraft,
} from '../../data-access';

@Component({
  selector: 'app-vpcr-comment-editor',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TPipe,
    GenericButton,
    GenericInput,
    GenericSelect,
    GenericSelectOption,
    GenericTextarea,
    GenericModal,
  ],
  template: `
    <generic-modal
      [open]="true"
      [title]="'vpcr.addComment' | t"
      (closed)="cancelled.emit()"
      class="comment-editor-modal"
    >
      <div class="editor-content">
        <!-- File and location info -->
        <div class="location-info">
          <div class="file-path">
            <span class="label">{{ 'vpcr.file' | t }}:</span>
            <span>{{ filePath() }}</span>
          </div>
          <div class="line-range">
            <span class="label">{{ 'vpcr.lines' | t }}:</span>
            <span>{{ startLine() }}-{{ endLine() }}</span>
          </div>
          <div class="side-info">
            <span class="label">{{ 'vpcr.side' | t }}:</span>
            <span>{{ side() === 'OLD' ? ('vpcr.old' | t) : ('vpcr.new' | t) }}</span>
          </div>
        </div>

        <!-- Target Type -->
        <generic-select
          [label]="'vpcr.targetType' | t"
          [required]="true"
          [value]="targetType()"
          [options]="targetTypeOptions"
          (valueChange)="targetType.set($event)"
        />

        <!-- For FILE target type, show file-specific options -->
        @if (targetType() === 'FILE') {
          <div class="file-options">
            <!-- Severity -->
            <generic-select
              [label]="'vpcr.severity' | t"
              [required]="true"
              [value]="severity()"
              [options]="severityOptions()"
              (valueChange)="severity.set($event)"
            />

            <!-- Side -->
            <generic-select
              [label]="'vpcr.commentSide' | t"
              [required]="true"
              [value]="side()"
              [options]="sideOptions"
              (valueChange)="side.set($event)"
            />

            <!-- Branch Role -->
            <generic-select
              [label]="'vpcr.branchRole' | t"
              [value]="branchRole()"
              [options]="branchRoleOptions"
              (valueChange)="branchRole.set($event)"
            />
          </div>
        }

        <!-- For PR_MESSAGE target type, show PR-specific options -->
        @if (targetType() === 'PR_MESSAGE') {
          <div class="pr-options">
            <generic-select
              [label]="'vpcr.prPart' | t"
              [value]="prPart()"
              [options]="prPartOptions"
              (valueChange)="prPart.set($event)"
            />
          </div>
        }

        <!-- Comment body -->
        <generic-textarea
          [label]="'vpcr.commentBody' | t"
          [required]="true"
          [value]="body()"
          (valueChange)="body.set($event)"
          [placeholder]="'vpcr.commentPlaceholder' | t"
          [rows]="4"
        />

        <!-- Suggested fix -->
        <generic-textarea
          [label]="'vpcr.suggestedFix' | t"
          [value]="suggestedFix()"
          (valueChange)="suggestedFix.set($event)"
          [placeholder]="'vpcr.suggestedFixPlaceholder' | t"
          [rows]="3"
        />
      </div>

      <div class="modal-actions">
        <generic-button variant="ghost" size="md" (click)="cancelled.emit()">
          {{ 'common.cancel' | t }}
        </generic-button>
        <generic-button
          variant="primary"
          size="md"
          [disabled]="!canSave()"
          (click)="save()"
        >
          {{ 'common.save' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .comment-editor-modal {
      max-width: 600px;
      width: 90vw;
    }

    .editor-content {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      padding: 1rem 0;
    }

    .location-info {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 1rem;
      padding: 1rem;
      background: var(--tpi-bg);
      border-radius: var(--tpi-radius-sm);
      margin-bottom: 1rem;
    }

    .location-info div {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .location-info label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-text-secondary);
      text-transform: uppercase;
    }

    .location-info span {
      font-family: monospace;
      font-size: 0.875rem;
    }

    .file-options,
    .pr-options {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border);
    }

    /* Ensure selects have consistent width */
    generic-select {
      width: 100%;
    }

    generic-textarea {
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VpcrCommentEditorComponent {
  private readonly i18n: I18nPort = inject<I18nPort>(I18nPort);

  // Inputs
  readonly filePath = input.required<string>();
  readonly startLine = input.required<number>();
  readonly endLine = input.required<number>();
  readonly side = input<VpcrSide>('NEW');
  readonly severities = input<readonly VpcrSeverity[]>(['BLOCKER', 'MAJOR', 'MINOR', 'SUGGESTION']);

  // Outputs
  readonly commentSaved = output<VpcrCommentDraft>();
  readonly cancelled = output<void>();

  // Form state
  readonly targetType = signal<VpcrTargetType>('FILE');
  readonly severity = signal<VpcrSeverity>('MINOR');
  readonly branchRole = signal<VpcrBranchRole | null>(null);
  readonly prPart = signal<VpcrPrPart | null>(null);
  readonly body = signal<string>('');
  readonly suggestedFix = signal<string | null>(null);

  // Options
  readonly targetTypeOptions: GenericSelectOption[] = [
    { value: 'FILE', label: this.i18n.t('vpcr.targetTypeFile') },
    { value: 'PR_MESSAGE', label: this.i18n.t('vpcr.targetTypePrMessage') },
  ];

  readonly sideOptions: GenericSelectOption[] = [
    { value: 'OLD', label: this.i18n.t('vpcr.sideOld') },
    { value: 'NEW', label: this.i18n.t('vpcr.sideNew') },
  ];

  readonly branchRoleOptions: GenericSelectOption[] = [
    { value: 'SOURCE', label: this.i18n.t('vpcr.branchRoleSource') },
    { value: 'TARGET', label: this.i18n.t('vpcr.branchRoleTarget') },
  ];

  readonly prPartOptions: GenericSelectOption[] = [
    { value: 'TITLE', label: this.i18n.t('vpcr.prPartTitle') },
    { value: 'DESCRIPTION', label: this.i18n.t('vpcr.prPartDescription') },
    { value: 'BRANCH', label: this.i18n.t('vpcr.prPartBranch') },
    { value: 'GENERAL', label: this.i18n.t('vpcr.prPartGeneral') },
  ];

  readonly severityOptions = computed<GenericSelectOption[]>(() => {
    const sev = this.severities();
    return sev.map((s: string) => ({
      value: s,
      label: this.i18n.t(`vpcr.severity${s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()}`),
    }));
  });

  readonly canSave = computed(() => {
    const b = this.body();
    const hasBody = b.trim().length > 0;
    
    if (this.targetType() === 'FILE') {
      const s = this.severity();
      return hasBody && !!s;
    }
    
    return hasBody;
  });

  save(): void {
    const comment: VpcrCommentDraft = {
      filePath: this.filePath(),
      targetType: this.targetType(),
      startLine: this.startLine(),
      endLine: this.endLine(),
      side: this.side(),
      prPart: this.targetType() === 'PR_MESSAGE' ? this.prPart() : null,
      branchRole: this.targetType() === 'FILE' ? this.branchRole() : null,
      severity: this.targetType() === 'FILE' ? this.severity() : 'MINOR',
      body: this.body(),
      suggestedFix: this.suggestedFix(),
    };

    this.commentSaved.emit(comment);
  }
}
