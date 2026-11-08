import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';

import { TPipe } from '../../../../../core/i18n';
import { GenericButton, GenericModal, GenericSpinner } from '@2026-p4-fe/ui';

import { ReviewChallengeAuthoringService } from '../data-access/review-challenge-authoring.service';
import { VpcrReviewChallengeAuthoringResponse } from '../data-access/review-challenge.models';

@Component({
  selector: 'app-review-challenge-authoring-page',
  standalone: true,
  imports: [CommonModule, TPipe, GenericButton, GenericModal, GenericSpinner],
  template: `
    <div class="review-challenge-authoring-page">
      @if (authoringResource() && !authoringResource().value()) {
        <div class="loading">
          <generic-spinner size="large"></generic-spinner>
          <p>{{ 'vpcr.loadingContent' | t }}</p>
        </div>
      } @else {
        <div class="authoring-page">
          <header class="page-header">
            <h1>{{ 'vpcr.authoringTitle' | t }}</h1>
            <div class="page-actions">
              <generic-button variant="primary" size="md" (click)="saveDraft()">
                {{ 'common.saveDraft' | t }}
              </generic-button>
              <generic-button variant="secondary" size="md" (click)="markReady()">
                {{ 'vpcr.markReady' | t }}
              </generic-button>
            </div>
          </div>
          <div class="authoring-content">
            <div class="content-fields">
              <div class="form-field">
                <label>{{ 'vpcr.title' | t }}</label>
                <div class="field-value">{{ authoringResource()?.value()?.title }}</div>
              </div>
              <div class="form-field">
                <label>{{ 'vpcr.statement' | t }}</label>
                <div class="field-value">{{ authoringResource()?.value()?.statement }}</div>
              </div>
              <div class="form-field">
                <label>{{ 'vpcr.language' | t }}</label>
                <div class="field-value">{{ authoringResource()?.value()?.language }}</div>
              </div>
              <div class="form-field">
                <label>{{ 'vpcr.contentLanguage' | t }}</label>
                <div class="field-value">{{ authoringResource()?.value()?.contentLanguage }}</div>
              </div>
              <div class="form-field">
                <label>{{ 'vpcr.status' | t }}</label>
                <div class="field-value">{{ authoringResource()?.value()?.status }}</div>
              </div>
            </div>
            <div class="files-section">
              <h3>{{ 'vpcr.files' | t }}</h3>
              <div class="file-list">
                @for (file of authoringResource()?.value()?.files || []; track file.path) {
                  <div class="file-item">
                    <span class="file-path">{{ file.path }}</span>
                    <span class="file-status">{{ file.status }}</span>
                    <span class="file-stats">+{{ file.additions }} / -{{ file.deletions }}</span>
                  </div>
                }
              </div>
            </div>
            <div class="findings-section">
              <h3>{{ 'vpcr.expectedFindings' | t }}</h3>
              <div class="findings-list">
                @for (finding of authoringResource()?.value()?.expectedFindings || []; track finding.title) {
                  <div class="finding-item">
                    <div class="finding-header">
                      <span class="finding-title">{{ finding.title }}</span>
                      <span class="finding-severity">{{ finding.severity }}</span>
                      <span class="finding-stale" *ngIf="finding.stale">{{ 'vpcr.stale' | t }}</span>
                    </div>
                    <div class="finding-explanation">{{ finding.explanation }}</div>
                    <div class="finding-anchors">
                      @for (anchor of finding.anchors || []; track anchor.startLine) {
                        <div class="finding-anchor">
                          <span>{{ anchor.filePath }}:{{ anchor.startLine }}-{{ anchor.endLine }} [{{ anchor.side }}]</span>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .review-challenge-authoring-page {
      max-width: 1200px;
      margin: 0 auto;
      padding: 2rem;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 2rem;
    }
    .page-actions {
      display: flex;
      gap: 1rem;
    }
    .authoring-content {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2rem;
    }
    .content-fields {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .form-field {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .form-field label {
      font-weight: 600;
      color: var(--tpi-text-secondary);
      font-size: 0.875rem;
    }
    .form-field .field-value {
      font-family: monospace;
      font-size: 0.875rem;
      background: var(--tpi-bg);
      padding: 0.75rem;
      border-radius: var(--tpi-radius-sm);
      border: 1px solid var(--tpi-border);
    }
    .content-header {
      margin-bottom: 1rem;
    }
    .content-meta {
      display: flex;
      gap: 1rem;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }
    .files-section, .findings-section {
      margin-top: 2rem;
    }
    .files-section h3, .findings-section h3 {
      font-size: 1rem;
      font-weight: 600;
      margin-bottom: 1rem;
    }
    .file-item, .finding-item {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
      background: var(--tpi-bg);
      margin-bottom: 0.5rem;
    }
    .finding-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.5rem;
    }
    .finding-title {
      font-weight: 600;
    }
    .finding-severity, .finding-stale {
      font-size: 0.75rem;
      padding: 0.25rem 0.5rem;
      border-radius: var(--tpi-radius-sm);
      font-weight: 600;
      text-transform: uppercase;
    }
    .finding-severity {
      color: var(--tpi-text-secondary);
    }
    .finding-stale {
      background: rgba(220, 53, 69, 0.1);
      color: var(--tpi-danger);
    }
    .finding-anchors {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin-top: 0.5rem;
    }
    .finding-anchor {
      font-size: 0.75rem;
      font-family: monospace;
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewChallengeAuthoringPageComponent {
  private readonly reviewChallengeAuthoringService = inject(ReviewChallengeAuthoringService);
  private readonly router = inject(Router);

  readonly challengeId = inject(ActivatedRoute).snapshot.paramMap.get('challengeId')!;

  readonly authoringResource = this.reviewChallengeAuthoringService.getAuthoring(this.challengeId);

  constructor() {}

  saveDraft() {
    // TODO: Implement draft saving with form data
    console.log('Save draft');
  }

  markReady() {
    this.reviewChallengeAuthoringService.markReady(this.challengeId).subscribe({
      next: () => {
        console.log('Marked as ready');
      },
      error: () => {
        console.error('Failed to mark as ready');
      },
    });
  }
}
