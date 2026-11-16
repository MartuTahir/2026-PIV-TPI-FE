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
  VpcrAuthoringDraft,
  clearVpcrAuthoringDraft,
  readVpcrAuthoringDraft,
  saveVpcrAuthoringDraft,
  vpcrAuthoringDraftKey,
} from '../../data-access/review-challenge-drafts.store';
import {
  DEFAULT_VPCR_LANGUAGE,
  VPCR_CONTENT_LANGUAGES,
  VPCR_LANGUAGES,
  VPCR_MAX_FILES,
  VPCR_PR_STATES,
  VPCR_SEVERITIES,
  VpcrContentLanguage,
  VpcrContentStatusResponse,
  VpcrDiffFile,
  VpcrExpectedFindingDraft,
  VpcrFileInput,
  VpcrLanguage,
  VpcrPrState,
  VpcrReviewChallengeAuthoringResponse,
  VpcrReviewChallengeRequest,
  VpcrSide,
  isVpcrFileChanged,
  isVpcrLanguage,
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

type VpcrSampleFiles = readonly [VpcrFileInput, VpcrFileInput, VpcrFileInput];

const SAMPLE_FILES_BY_LANGUAGE: Record<VpcrLanguage, VpcrSampleFiles> = {
  JAVA: [
    {
      path: 'src/main/java/com/example/discounts/DiscountService.java',
      originalContent: `package com.example.discounts;

import java.math.BigDecimal;

public class DiscountService {
    public BigDecimal calculateTotal(BigDecimal subtotal) {
        return subtotal;
    }
}
`,
      modifiedContent: `package com.example.discounts;

import java.math.BigDecimal;

public class DiscountService {
    private final DiscountPolicy discountPolicy;

    public DiscountService(DiscountPolicy discountPolicy) {
        this.discountPolicy = discountPolicy;
    }

    public BigDecimal calculateTotal(BigDecimal subtotal, boolean loyaltyMember) {
        return subtotal.subtract(discountPolicy.discountFor(subtotal, loyaltyMember));
    }
}
`,
    },
    {
      path: 'src/main/java/com/example/discounts/DiscountPolicy.java',
      originalContent: null,
      modifiedContent: `package com.example.discounts;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class DiscountPolicy {
    private static final BigDecimal MINIMUM_SUBTOTAL = new BigDecimal("100.00");
    private static final BigDecimal STANDARD_RATE = new BigDecimal("0.10");
    private static final BigDecimal MEMBER_RATE = new BigDecimal("0.15");

    public BigDecimal discountFor(BigDecimal subtotal, boolean loyaltyMember) {
        if (subtotal.compareTo(MINIMUM_SUBTOTAL) <= 0) {
            return BigDecimal.ZERO;
        }

        BigDecimal rate = loyaltyMember ? MEMBER_RATE : STANDARD_RATE;
        return subtotal.multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }
}
`,
    },
    {
      path: 'src/test/java/com/example/discounts/DiscountServiceTest.java',
      originalContent: null,
      modifiedContent: `package com.example.discounts;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class DiscountServiceTest {
    private final DiscountService service = new DiscountService(new DiscountPolicy());

    @Test
    void keepsSubtotalBelowMinimum() {
        assertEquals(
            new BigDecimal("99.00"),
            service.calculateTotal(new BigDecimal("99.00"), false));
    }

    @Test
    void appliesStandardDiscountAboveMinimum() {
        assertEquals(
            new BigDecimal("135.00"),
            service.calculateTotal(new BigDecimal("150.00"), false));
    }

    @Test
    void appliesMemberDiscountAboveMinimum() {
        assertEquals(
            new BigDecimal("170.00"),
            service.calculateTotal(new BigDecimal("200.00"), true));
    }
}
`,
    },
  ],
  JAVASCRIPT: [
    {
      path: 'src/discount-service.js',
      originalContent: `export function calculateTotal(subtotal) {
  return subtotal;
}
`,
      modifiedContent: `import { discountFor } from './discount-policy.js';

export function calculateTotal(subtotal, loyaltyMember) {
  return subtotal - discountFor(subtotal, loyaltyMember);
}
`,
    },
    {
      path: 'src/discount-policy.js',
      originalContent: null,
      modifiedContent: `const MINIMUM_SUBTOTAL = 100;
const STANDARD_RATE = 0.1;
const MEMBER_RATE = 0.15;

export function discountFor(subtotal, loyaltyMember) {
  if (subtotal <= MINIMUM_SUBTOTAL) {
    return 0;
  }

  const rate = loyaltyMember ? MEMBER_RATE : STANDARD_RATE;
  return Math.round(subtotal * rate * 100) / 100;
}
`,
    },
    {
      path: 'tests/discount-service.test.js',
      originalContent: null,
      modifiedContent: `import { expect, test } from 'vitest';
import { calculateTotal } from '../src/discount-service.js';

test('keeps a subtotal below the minimum', () => {
  expect(calculateTotal(99, false)).toBe(99);
});

test('applies the standard discount above the minimum', () => {
  expect(calculateTotal(150, false)).toBe(135);
});

test('applies the member discount above the minimum', () => {
  expect(calculateTotal(200, true)).toBe(170);
});
`,
    },
  ],
  TYPESCRIPT: [
    {
      path: 'src/discount-service.ts',
      originalContent: `export function calculateTotal(subtotal: number): number {
  return subtotal;
}
`,
      modifiedContent: `import { discountFor } from './discount-policy.js';

export function calculateTotal(subtotal: number, loyaltyMember: boolean): number {
  return subtotal - discountFor(subtotal, loyaltyMember);
}
`,
    },
    {
      path: 'src/discount-policy.ts',
      originalContent: null,
      modifiedContent: `const MINIMUM_SUBTOTAL = 100;
const STANDARD_RATE = 0.1;
const MEMBER_RATE = 0.15;

export function discountFor(subtotal: number, loyaltyMember: boolean): number {
  if (subtotal <= MINIMUM_SUBTOTAL) {
    return 0;
  }

  const rate = loyaltyMember ? MEMBER_RATE : STANDARD_RATE;
  return Math.round(subtotal * rate * 100) / 100;
}
`,
    },
    {
      path: 'tests/discount-service.test.ts',
      originalContent: null,
      modifiedContent: `import { expect, test } from 'vitest';
import { calculateTotal } from '../src/discount-service.js';

test('keeps a subtotal below the minimum', () => {
  expect(calculateTotal(99, false)).toBe(99);
});

test('applies the standard discount above the minimum', () => {
  expect(calculateTotal(150, false)).toBe(135);
});

test('applies the member discount above the minimum', () => {
  expect(calculateTotal(200, true)).toBe(170);
});
`,
    },
  ],
  CSHARP: [
    {
      path: 'src/Discounts/DiscountService.cs',
      originalContent: `namespace Discounts;

public sealed class DiscountService
{
    public decimal CalculateTotal(decimal subtotal) => subtotal;
}
`,
      modifiedContent: `namespace Discounts;

public sealed class DiscountService(DiscountPolicy discountPolicy)
{
    public decimal CalculateTotal(decimal subtotal, bool loyaltyMember) =>
        subtotal - discountPolicy.DiscountFor(subtotal, loyaltyMember);
}
`,
    },
    {
      path: 'src/Discounts/DiscountPolicy.cs',
      originalContent: null,
      modifiedContent: `namespace Discounts;

public sealed class DiscountPolicy
{
    private const decimal MinimumSubtotal = 100m;
    private const decimal StandardRate = 0.10m;
    private const decimal MemberRate = 0.15m;

    public decimal DiscountFor(decimal subtotal, bool loyaltyMember)
    {
        if (subtotal <= MinimumSubtotal)
        {
            return 0m;
        }

        var rate = loyaltyMember ? MemberRate : StandardRate;
        return decimal.Round(subtotal * rate, 2, MidpointRounding.AwayFromZero);
    }
}
`,
    },
    {
      path: 'tests/DiscountServiceTests.cs',
      originalContent: null,
      modifiedContent: `using Discounts;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace Discounts.Tests;

[TestClass]
public sealed class DiscountServiceTests
{
    private readonly DiscountService service = new(new DiscountPolicy());

    [TestMethod]
    public void KeepsSubtotalBelowMinimum() =>
        Assert.AreEqual(99m, service.CalculateTotal(99m, false));

    [TestMethod]
    public void AppliesStandardDiscountAboveMinimum() =>
        Assert.AreEqual(135m, service.CalculateTotal(150m, false));

    [TestMethod]
    public void AppliesMemberDiscountAboveMinimum() =>
        Assert.AreEqual(170m, service.CalculateTotal(200m, true));
}
`,
    },
  ],
};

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
        @if (unsupportedLanguage()) {
          <generic-callout tone="warning" [title]="'vpcr.authoring.unsupportedLanguageTitle' | t">
            {{ 'vpcr.authoring.unsupportedLanguageMessage' | t }}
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
        @if (pendingLocalDraft()) {
          <generic-callout tone="info" [title]="'vpcr.localDraft.restoreTitle' | t">
            <p>{{ 'vpcr.localDraft.authoringRestoreMessage' | t }}</p>
            <div action>
              <generic-button variant="primary" size="sm" (click)="restoreLocalDraft()">
                {{ 'vpcr.localDraft.restore' | t }}
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="discardLocalDraft()">
                {{ 'vpcr.localDraft.discard' | t }}
              </generic-button>
            </div>
          </generic-callout>
        }
        @if (localDraftMessage(); as localMessage) {
          <generic-callout tone="warning" [title]="'vpcr.localDraft.unavailableTitle' | t">
            {{ localMessage | t }}
          </generic-callout>
        }
        @if (localDraftState() === 'saving') {
          <p aria-live="polite">{{ 'vpcr.localDraft.saving' | t }}</p>
        } @else if (localDraftState() === 'saved') {
          <p aria-live="polite">{{ 'vpcr.localDraft.saved' | t }}</p>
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
            <generic-select
              [label]="'vpcr.authoring.languageLabel' | t"
              [options]="languageOptions"
              [value]="language()"
              (valueChange)="setLanguage($event)"
              [disabled]="!canSelectLanguage()"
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
  readonly language = signal<VpcrLanguage>(DEFAULT_VPCR_LANGUAGE);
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
  readonly pendingLocalDraft = signal<VpcrAuthoringDraft | null>(null);
  readonly localDraftMessage = signal<string | null>(null);
  readonly localDraftState = signal<'idle' | 'saving' | 'saved'>('idle');
  readonly unsupportedLanguage = signal<string | null>(null);
  private readonly checkedDraftKey = signal<string | null>(null);
  private loadedDraftKey: string | null = null;
  private readonly authoringDraftKey = computed(() =>
    vpcrAuthoringDraftKey(
      this.challengeId,
      this.authoring.hasValue() ? (this.authoring.value()?.contentVersionId ?? null) : null,
    ),
  );

  readonly canSelectLanguage = computed(() => this.permissions.can('authorChallenges'));
  readonly canWrite = computed(
    () => this.canSelectLanguage() && this.unsupportedLanguage() === null,
  );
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
  protected readonly languageOptions: GenericSelectOption[] = VPCR_LANGUAGES.map(language => ({
    value: language,
    label: this.i18n.t(`vpcr.programmingLanguage.${language.toLowerCase()}`),
  }));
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
      const preserveLocal = this.preserveLocalOnNextSeed;
      this.adopt(response, !preserveLocal);
      this.preserveLocalOnNextSeed = false;
      if (!preserveLocal) this.readLocalDraft(response);
    });
    effect(() => {
      if (!this.missingContent()) return;
      const key = vpcrAuthoringDraftKey(this.challengeId, null);
      if (this.checkedDraftKey() === key) return;
      this.readLocalDraft(null);
    });
    effect(() => {
      const status = this.contentStatus.hasValue() ? this.contentStatus.value() : undefined;
      if (status) this.contentStatusValue.set(status);
      else if (httpStatusOf(this.contentStatus.error()) === 404) this.contentStatusValue.set(null);
    });
    effect(onCleanup => {
      const key = this.authoringDraftKey();
      if (
        this.checkedDraftKey() !== key ||
        this.pendingLocalDraft() ||
        !this.dirty() ||
        this.saving() ||
        this.markingReady() ||
        this.contentStatusValue()?.contentReady
      )
        return;

      const draft = this.currentLocalDraft();
      const timeout = setTimeout(() => {
        if (saveVpcrAuthoringDraft(key, draft)) {
          this.localDraftMessage.set(null);
          this.localDraftState.set('saved');
        } else {
          this.localDraftMessage.set('vpcr.localDraft.storageError');
          this.localDraftState.set('idle');
        }
      }, 1000);
      onCleanup(() => clearTimeout(timeout));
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

  protected setLanguage(value: string): void {
    if (!isVpcrLanguage(value)) return;
    this.language.set(value);
    this.unsupportedLanguage.set(null);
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
    const sampleFiles = SAMPLE_FILES_BY_LANGUAGE[this.language()];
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
    this.prTitle.set('Aplicar descuentos a los totales');
    this.prDescription.set(
      // i18n-exempt: sample authoring data, not UI copy.
      'Se agregan reglas de descuento para clientes estándar y miembros al servicio de totales.',
    );
    this.prAuthor.set('ana.dev');
    this.prState.set('OPEN');
    this.headBranch.set('feature/discount-policy');
    this.baseBranch.set('develop');
    this.files.set(sampleFiles);
    this.findings.set([
      {
        id: generateUuidV4(),
        // i18n-exempt: sample authoring data, not UI copy.
        title: 'Se excluye incorrectamente el subtotal mínimo exacto',
        severity: 'MAJOR',
        filePath: sampleFiles[1].path,
        explanation:
          // i18n-exempt: sample authoring data, not UI copy.
          'El mínimo es inclusivo, pero esta comparación omite un subtotal de exactamente 100.00.',
        anchors: [],
      },
      {
        id: generateUuidV4(),
        // i18n-exempt: sample authoring data, not UI copy.
        title: 'Las pruebas no cubren el límite inclusivo del mínimo',
        severity: 'SUGGESTION',
        filePath: sampleFiles[2].path,
        explanation:
          // i18n-exempt: sample authoring data, not UI copy.
          'Las pruebas cubren montos por debajo y por encima del mínimo, pero no el valor exacto.',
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
    const problems = vpcrFileProblems(this.files(), this.language());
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
    const problems = vpcrFileProblems(this.files(), this.language());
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
          this.clearLocalDrafts(response.contentVersionId ?? null);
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
    const problems = vpcrReadyProblems(
      this.files(),
      this.findings(),
      this.hasCurrentPreview(),
      this.language(),
    );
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
          this.clearLocalDrafts(response.contentVersionId ?? null);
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

  protected restoreLocalDraft(): void {
    const draft = this.pendingLocalDraft();
    if (!draft) return;

    this.title.set(draft.title);
    this.statement.set(draft.statement);
    this.language.set(draft.language ?? DEFAULT_VPCR_LANGUAGE);
    this.unsupportedLanguage.set(null);
    this.contentLanguage.set(draft.contentLanguage);
    this.evaluationConfigRef.set(draft.evaluationConfigRef);
    this.conventionsText.set(draft.conventionsText);
    this.prNumber.set(draft.prNumber);
    this.prTitle.set(draft.prTitle);
    this.prDescription.set(draft.prDescription);
    this.prAuthor.set(draft.prAuthor);
    this.prState.set(draft.prState);
    this.headBranch.set(draft.headBranch);
    this.baseBranch.set(draft.baseBranch);
    this.files.set(draft.files);
    this.findings.set(draft.findings);
    this.anchorFindingId.set(draft.activeFindingId);
    this.anchorSide.set(draft.anchorSide);
    this.anchorSelection.set(draft.anchorSelection);
    this.pendingLocalDraft.set(null);
    this.dirty.set(true);
    this.invalidatePreview();
    this.localDraftState.set('saving');
  }

  protected discardLocalDraft(): void {
    if (this.loadedDraftKey && !clearVpcrAuthoringDraft(this.loadedDraftKey)) {
      this.localDraftMessage.set('vpcr.localDraft.storageError');
      return;
    }
    this.pendingLocalDraft.set(null);
    this.localDraftMessage.set(null);
  }

  private touch(): void {
    this.markDirty();
    this.invalidatePreview();
  }

  private markDirty(): void {
    this.dirty.set(true);
    this.localDraftState.set('saving');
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
      language: this.language(),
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

  private currentLocalDraft(): VpcrAuthoringDraft {
    const selectedFinding = this.findings().find(finding => finding.id === this.anchorFindingId());
    const selection = this.anchorSelection();
    return {
      schemaVersion: 1,
      contentVersionId: this.authoring.hasValue()
        ? (this.authoring.value()?.contentVersionId ?? null)
        : null,
      title: this.title(),
      statement: this.statement(),
      language: this.language(),
      contentLanguage: this.contentLanguage(),
      evaluationConfigRef: this.evaluationConfigRef(),
      conventionsText: this.conventionsText(),
      prNumber: this.prNumber(),
      prTitle: this.prTitle(),
      prDescription: this.prDescription(),
      prAuthor: this.prAuthor(),
      prState: this.prState(),
      headBranch: this.headBranch(),
      baseBranch: this.baseBranch(),
      files: this.files(),
      findings: this.findings(),
      activeFile: selection?.filePath ?? selectedFinding?.filePath ?? '',
      activeFindingId: this.anchorFindingId(),
      anchorSide: this.anchorSide(),
      anchorSelection: selection,
      updatedAt: new Date().toISOString(),
    };
  }

  private readLocalDraft(response: VpcrReviewChallengeAuthoringResponse | null): void {
    const key = vpcrAuthoringDraftKey(this.challengeId, response?.contentVersionId ?? null);
    if (this.checkedDraftKey() === key) return;
    this.checkedDraftKey.set(key);
    this.loadedDraftKey = key;

    if (response?.status === 'READY') {
      if (!clearVpcrAuthoringDraft(key)) {
        this.localDraftMessage.set('vpcr.localDraft.storageError');
      }
      return;
    }

    const result = readVpcrAuthoringDraft(key);
    if (result.kind === 'draft') {
      if (result.value.contentVersionId !== (response?.contentVersionId ?? null)) {
        this.localDraftMessage.set('vpcr.localDraft.invalid');
        return;
      }
      this.pendingLocalDraft.set(result.value);
    } else if (result.kind === 'invalid') {
      this.localDraftMessage.set('vpcr.localDraft.invalid');
    } else if (result.kind === 'unavailable') {
      this.localDraftMessage.set('vpcr.localDraft.storageError');
    }
  }

  private clearLocalDrafts(contentVersionId: string | null): void {
    const keys = new Set([
      this.loadedDraftKey,
      this.authoringDraftKey(),
      vpcrAuthoringDraftKey(this.challengeId, contentVersionId),
    ]);
    let cleared = true;
    for (const key of keys) {
      if (key && !clearVpcrAuthoringDraft(key)) cleared = false;
    }
    this.pendingLocalDraft.set(null);
    this.localDraftState.set('idle');
    this.localDraftMessage.set(cleared ? null : 'vpcr.localDraft.storageError');
    const nextKey = vpcrAuthoringDraftKey(this.challengeId, contentVersionId);
    this.loadedDraftKey = nextKey;
    this.checkedDraftKey.set(nextKey);
  }

  private adopt(response: VpcrReviewChallengeAuthoringResponse, overwrite: boolean): void {
    this.lockVersion.set(response.lockVersion);
    this.versionNumber.set(response.versionNumber);
    this.contentHash.set(response.contentHash);
    if (response.language === null || response.language === undefined) {
      this.language.set(DEFAULT_VPCR_LANGUAGE);
      this.unsupportedLanguage.set(null);
    } else if (isVpcrLanguage(response.language)) {
      this.language.set(response.language);
      this.unsupportedLanguage.set(null);
    } else {
      this.language.set(DEFAULT_VPCR_LANGUAGE);
      this.unsupportedLanguage.set(response.language);
    }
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
