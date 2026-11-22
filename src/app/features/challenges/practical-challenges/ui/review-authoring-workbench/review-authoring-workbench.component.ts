import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericPageLoading,
  GenericSelect,
  type GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ApiError, httpStatusOf } from '../../../../../core/models/problem-details.model';
import { generateUuidV4 } from '../../../../../core/utils/secure-random-uuid';
import { vpcrErrorKey } from '../../data-access/review-challenge-errors';
import { ReviewChallengeAuthoringService } from '../../data-access/review-challenge-authoring.service';
import {
  clearVpcrAuthoringDraft,
  readVpcrAuthoringDraft,
  saveVpcrAuthoringDraft,
  vpcrAuthoringDraftKey,
  VpcrAuthoringDraft,
} from '../../data-access/review-challenge-drafts.store';
import {
  DEFAULT_VPCR_LANGUAGE,
  VPCR_LANGUAGE_EXTENSIONS,
  VPCR_LANGUAGES,
  VPCR_MAX_FILES,
  VPCR_PR_STATES,
  VPCR_SEVERITIES,
  VpcrDiffFile,
  VpcrExpectedFindingDraft,
  VpcrFileInput,
  VpcrLanguage,
  VpcrPrState,
  VpcrReviewChallengeAuthoringResponse,
  VpcrReviewChallengeRequest,
  VpcrSide,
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

/**
 * The conditions the backend reports in the preview, each with the key that tells the author
 * about it. A condition this screen does not know about falls back to a generic message.
 */
const PREVIEW_WARNING_KEYS: Readonly<Record<string, string>> = {
  original_has_no_final_newline: 'vpcr.authoring.warningNoFinalNewlineOriginal',
  modified_has_no_final_newline: 'vpcr.authoring.warningNoFinalNewlineModified',
  'file has no changes': 'vpcr.authoring.warningNoChanges',
};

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
        assertEquals(new BigDecimal("99"), service.calculateTotal(new BigDecimal("99")));
    }

    @Test
    void appliesStandardDiscountAboveMinimum() {
        assertEquals(new BigDecimal("135"), service.calculateTotal(new BigDecimal("150")));
    }

    @Test
    void appliesMemberDiscountAboveMinimum() {
        assertEquals(new BigDecimal("170"), service.calculateTotal(new BigDecimal("200"), true));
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

/** Virtual peer code review authoring workbench: three stages (PR/files, findings, READY). */
@Component({
  selector: 'app-review-authoring-workbench',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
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
      <section class="page">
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
            <generic-button variant="ghost" size="sm" (click)="back.emit()">
              {{ 'common.actions.back' | t }}
            </generic-button>
            <generic-button
              variant="ghost"
              size="sm"
              (click)="loadExample()"
              [disabled]="!canWrite() || saving() || markingReady()"
            >
              {{ 'vpcr.authoring.loadExample' | t }}
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              (click)="preview()"
              [disabled]="!canWrite() || previewing() || saving() || markingReady()"
            >
              {{ 'vpcr.authoring.preview' | t }}
            </generic-button>
            <generic-button
              variant="primary"
              size="sm"
              (click)="saveDraft()"
              [disabled]="!canWrite() || saving() || markingReady()"
            >
              {{ 'common.actions.save' | t }}
            </generic-button>
            <generic-button
              variant="success"
              size="sm"
              (click)="markReady()"
              [disabled]="!canWrite() || saving() || markingReady()"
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
        @if (conflictOpen()) {
          <generic-callout tone="danger" [title]="'vpcr.errors.conflict' | t">
            <p>{{ conflictMessage() }}</p>
            <generic-button action variant="secondary" size="sm" (click)="takeIncomingVersion()">
              {{ 'vpcr.errors.conflictTakeIncoming' | t }}
            </generic-button>
          </generic-callout>
        }
        @if (pendingLocalDraft()) {
          <generic-callout tone="info" [title]="'vpcr.localDraft.restoreTitle' | t">
            <p>{{ 'vpcr.localDraft.authoringRestoreMessage' | t }}</p>
            <div action>
              <generic-button
                variant="primary"
                size="sm"
                (click)="restoreLocalDraft()"
                [disabled]="saving() || markingReady()"
              >
                {{ 'vpcr.localDraft.restore' | t }}
              </generic-button>
              <generic-button
                variant="ghost"
                size="sm"
                (click)="discardLocalDraft()"
                [disabled]="saving() || markingReady()"
              >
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
              [options]="languageOptions()"
              [value]="language()"
              (valueChange)="setLanguage($event)"
              [disabled]="!canSelectLanguage()"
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
              [label]="'vpcr.prTitle' | t"
              [value]="prTitle()"
              (valueChange)="setPrTitle($event)"
              [disabled]="!canWrite()"
            />
            <generic-select
              [label]="'vpcr.prStateLabel' | t"
              [options]="prStateOptions()"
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
          </div>
          <div class="grid two">
            <generic-input
              [label]="'vpcr.baseBranch' | t"
              [value]="baseBranch()"
              (valueChange)="setBaseBranch($event)"
              [disabled]="!canWrite()"
            />
            <generic-textarea
              [label]="'vpcr.prDescription' | t"
              [value]="prDescription()"
              (valueChange)="setPrDescription($event)"
              [rows]="3"
              [disabled]="!canWrite()"
            />
          </div>
          <div class="grid two">
            <generic-input
              [label]="'vpcr.prNumber' | t"
              type="number"
              [value]="prNumber()"
              (valueChange)="setPrNumber($event)"
              [disabled]="!canWrite()"
              class="short-field"
            />
            <generic-input
              [label]="'vpcr.prAuthor' | t"
              [value]="prAuthor()"
              (valueChange)="setPrAuthor($event)"
              [disabled]="!canWrite()"
              class="short-field"
            />
          </div>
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
                  [ariaLabel]="removeFileLabel(file.path)"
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
            <h2>{{ 'vpcr.authoring.preview' | t }}</h2>
          </div>
          @if (previewStale()) {
            <generic-callout tone="warning" [title]="'vpcr.authoring.previewStale' | t">
              {{ 'vpcr.authoring.previewStaleHint' | t }}
            </generic-callout>
          }
          @if (previewWarnings().length) {
            <generic-callout tone="warning" [title]="'vpcr.authoring.warnings' | t">
              <ul>
                @for (warning of previewWarningKeys(); track warning) {
                  <li>{{ warning | t }}</li>
                }
              </ul>
            </generic-callout>
          }
          @if (previewFiles().length) {
            <app-vpcr-diff-viewer
              [files]="previewFiles()"
              [interactive]="canWrite()"
              [allowedSides]="[anchorSide()]"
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
                    [options]="sideOptions()"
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
                  [disabled]="!canWrite() || attaching()"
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
                  [ariaLabel]="removeFindingLabel(finding.title)"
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
                  [options]="severityOptions()"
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
      </section>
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
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewAuthoringWorkbenchComponent {
  readonly challengeId = input.required<string>();
  readonly back = output<void>();

  protected readonly maxFiles = VPCR_MAX_FILES;

  private readonly authoringService = inject(ReviewChallengeAuthoringService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly authoring = this.authoringService.getAuthoring(() => this.challengeId());

  readonly title = signal('');
  readonly statement = signal('');
  readonly language = signal<VpcrLanguage>(DEFAULT_VPCR_LANGUAGE);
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
  readonly contentHash = signal<string | null>(null);
  readonly saving = signal(false);
  readonly previewing = signal(false);
  readonly attaching = signal(false);
  readonly markingReady = signal(false);
  readonly message = signal<string | null>(null);
  readonly messageTone = signal<'info' | 'success' | 'warning' | 'danger'>('info');
  readonly problemKeys = signal<readonly string[]>([]);
  readonly dirty = signal(false);
  /** True while the author decides what to do with the version that arrived while editing. */
  readonly conflictOpen = signal(false);
  /** The version that arrived while the author was editing. */
  readonly incomingVersion = computed(() =>
    this.conflictOpen() ? (this.authoring.value()?.versionNumber ?? null) : null,
  );
  /** What the conflict says: the version that arrived, or that it is on its way. */
  readonly conflictMessage = computed(() => {
    const version = this.incomingVersion();
    return version === null
      ? this.i18n.t('vpcr.errors.conflictIncomingUnknown')
      : this.i18n.t('vpcr.errors.conflictIncoming', { version });
  });
  /**
   * Bumped by every edit. A save only clears `dirty` when nothing changed while the request was
   * in flight, so typing during a save never ends up marked as persisted.
   */
  private editRevision = 0;
  readonly pendingLocalDraft = signal<VpcrAuthoringDraft | null>(null);
  readonly localDraftMessage = signal<string | null>(null);
  readonly localDraftState = signal<'idle' | 'saving' | 'saved'>('idle');
  readonly unsupportedLanguage = signal<string | null>(null);
  private readonly checkedDraftKey = signal<string | null>(null);
  private loadedDraftKey: string | null = null;
  /** The challenge whose content the form holds: another one starts from its own content. */
  private formChallengeId: string | null = null;
  /** True while the form still has to be filled with the response of the current challenge. */
  private pendingAdoption = false;
  private readonly authoringDraftKey = computed(() =>
    vpcrAuthoringDraftKey(
      this.challengeId(),
      this.authoring.hasValue() ? (this.authoring.value()?.contentVersionId ?? null) : null,
    ),
  );

  readonly missingContent = computed(
    // Only a refused read that is not a 404 shows the error callout: without this the screen
    // said "there is no content" and "it could not be read" at the same time.
    () =>
      !this.authoring.hasValue() &&
      (!this.authoring.error() || httpStatusOf(this.authoring.error()) === 404),
  );
  readonly settledEmpty = computed(
    () => !this.authoring.hasValue() && httpStatusOf(this.authoring.error()) === 404,
  );
  readonly loadError = computed(() => {
    const error = this.authoring.error();
    if (!error || httpStatusOf(error) === 404) return null;
    return httpStatusOf(error) === 403
      ? this.i18n.t('vpcr.errors.forbidden')
      : this.i18n.t('vpcr.errorLoadingMessage');
  });
  readonly loading = computed(() => this.authoring.isLoading() && !this.authoring.hasValue());
  readonly statusText = computed(() => {
    const status = this.authoring.value()?.status;
    return status === 'READY'
      ? 'vpcr.statusReady'
      : status === 'DRAFT'
        ? 'vpcr.statusDraft'
        : 'vpcr.statusEmpty';
  });
  readonly statusTone = computed(() => {
    const status = this.authoring.value()?.status;
    return status === 'READY' ? 'success' : status === 'DRAFT' ? 'primary' : 'neutral';
  });
  readonly canWrite = computed(() => !this.loading() && this.loadError() === null);

  readonly languageOptions = computed<GenericSelectOption[]>(() =>
    VPCR_LANGUAGES.map(lang => ({
      value: lang,
      label: this.i18n.t(`vpcr.programmingLanguage.${lang.toLowerCase()}`),
    })),
  );
  readonly prStateOptions = computed<GenericSelectOption[]>(() =>
    VPCR_PR_STATES.map(state => ({
      value: state,
      label: this.i18n.t(`vpcr.prState.${state}`),
    })),
  );
  readonly severityOptions = computed<GenericSelectOption[]>(() =>
    VPCR_SEVERITIES.map(severity => ({
      value: severity,
      label: this.i18n.t(`vpcr.severity${this.capitalize(severity)}`),
    })),
  );
  readonly sideOptions = computed<GenericSelectOption[]>(() => [
    { value: 'OLD', label: this.i18n.t('vpcr.sideOld') },
    { value: 'NEW', label: this.i18n.t('vpcr.sideNew') },
  ]);
  readonly fileOptions = computed<GenericSelectOption[]>(() =>
    this.files().map(file => ({ value: file.path, label: file.path })),
  );
  readonly findingOptions = computed<GenericSelectOption[]>(() =>
    this.findings().map(finding => ({ value: finding.id, label: finding.title })),
  );
  /**
   * The warnings of the preview as translation keys. The backend reports conditions, not text
   * to show: the screen never renders what the backend wrote.
   */
  readonly previewWarningKeys = computed(() =>
    this.previewWarnings().map(
      warning => PREVIEW_WARNING_KEYS[warning] ?? 'vpcr.authoring.warningUnknown',
    ),
  );

  constructor() {
    effect(() => {
      const challengeId = this.challengeId();
      const response = this.authoring.value();
      if (this.formChallengeId !== challengeId) {
        // Another challenge: the edits on screen belong to the previous one, so the
        // form starts empty and takes the content of the challenge now opened.
        this.formChallengeId = challengeId;
        this.pendingAdoption = true;
        this.resetForm();
      }
      if (!response || this.authoring.isLoading()) return;
      if (this.conflictOpen()) {
        // The conflict waits for the author: the stale version stays, so a save cannot
        // overwrite the other author's work without the author asking for it.
        return;
      }
      if (this.pendingAdoption) {
        this.pendingAdoption = false;
        this.adopt(response, true);
        return;
      }
      // A later reload (after a save or a conflict) must not overwrite the local
      // edits: only the version metadata is refreshed, the form is left alone.
      this.adopt(response, false);
    });

    effect(() => {
      const key = this.authoringDraftKey();
      const response = this.authoring.value();
      if (response?.status === 'READY') {
        // Published: there is nothing left for the local draft to protect.
        if (this.loadedDraftKey && !clearVpcrAuthoringDraft(this.loadedDraftKey)) {
          this.localDraftMessage.set('vpcr.localDraft.storageError');
        }
        this.loadedDraftKey = null;
        this.checkedDraftKey.set(null);
        return;
      }
      if (!response && !this.settledEmpty()) {
        // The first read is still running, or it failed. A failed read must not throw the local
        // draft away: it is the only copy of the edits still on screen, and the form stays
        // blocked until the retry answers.
        return;
      }
      if (this.checkedDraftKey() === key) return;
      this.checkedDraftKey.set(key);
      this.loadedDraftKey = key;

      const result = readVpcrAuthoringDraft(key);
      if (result.kind === 'draft') {
        if (result.value.contentVersionId !== (response?.contentVersionId ?? null)) {
          // It can never be restored for this version, so it is dropped instead of staying in
          // the storage under a key nobody reads again.
          clearVpcrAuthoringDraft(key);
          this.localDraftMessage.set('vpcr.localDraft.invalid');
          return;
        }
        this.pendingLocalDraft.set(result.value);
      } else if (result.kind === 'invalid') {
        this.localDraftMessage.set('vpcr.localDraft.invalid');
      } else if (result.kind === 'unavailable') {
        this.localDraftMessage.set('vpcr.localDraft.storageError');
      }
    });

    effect(onCleanup => {
      const key = this.authoringDraftKey();
      // Only what the author changed is worth a local copy: writing the state as it arrived
      // would offer a "local draft" on the next visit for edits that never happened, and would
      // bring back the draft right after it was discarded.
      if (!key || this.checkedDraftKey() !== key || this.pendingLocalDraft() || !this.dirty())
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
    if (isVpcrLanguage(value)) {
      this.language.set(value);
      // The language is available now: the unsupported one is forgotten.
      this.unsupportedLanguage.set(null);
      this.touch();
      // The extensions of the files belong to the language they were written for.
      this.reportFileProblems();
    }
  }

  protected canSelectLanguage(): boolean {
    // The select stays enabled: the teacher picks one of the available languages and the
    // unsupported one is forgotten.
    return this.canWrite();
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
    this.files.update(files => {
      const next = [...files];
      next[index] = { ...next[index], path: value };
      return next;
    });
    this.touch();
    // Validación en tiempo real del archivo (extensión vs lenguaje, etc.)
    this.reportFileProblems();
  }

  protected updateFileOriginal(index: number, value: string): void {
    this.files.update(files => {
      const next = [...files];
      next[index] = { ...next[index], originalContent: value || null };
      return next;
    });
    this.touch();
  }

  protected updateFileModified(index: number, value: string): void {
    this.files.update(files => {
      const next = [...files];
      next[index] = { ...next[index], modifiedContent: value || null };
      return next;
    });
    this.touch();
  }

  protected addFile(): void {
    const directory = this.language() === 'JAVA' ? 'src/main/java/' : 'src/';
    const extension = VPCR_LANGUAGE_EXTENSIONS[this.language()][0] ?? '.txt';
    const used = new Set(this.files().map(file => file.path));
    let index = this.files().length + 1;
    let path = `${directory}Example${index}${extension}`;
    while (used.has(path)) {
      index += 1;
      path = `${directory}Example${index}${extension}`;
    }
    this.files.update(files => [...files, { path, originalContent: '', modifiedContent: '' }]);
    this.touch();
    this.reportFileProblems();
  }

  /** The file rules on screen as soon as the files or the language change. */
  private reportFileProblems(): void {
    const problems = vpcrFileProblems(this.files(), this.language());
    if (problems.length) this.showProblems(problems.map(problem => problem.message));
  }

  protected removeFile(index: number): void {
    this.files.update(files => files.filter((_, i) => i !== index));
    this.touch();
  }

  /** The name the screen reader reads for the button that removes a file. */
  protected removeFileLabel(path: string): string {
    return this.i18n.t('vpcr.authoring.removeFile', { path: path || this.i18n.t('vpcr.untitled') });
  }

  /** The name the screen reader reads for the button that removes a finding. */
  protected removeFindingLabel(title: string): string {
    return this.i18n.t('vpcr.authoring.removeFinding', {
      title: title || this.i18n.t('vpcr.untitled'),
    });
  }

  protected fileWarning(file: VpcrFileInput): string | null {
    const original = file.originalContent ?? '';
    const modified = file.modifiedContent ?? '';
    if (original === modified && original.length > 0) {
      // A key, not the translated sentence: the template pipes it through `t`.
      return 'vpcr.validation.fileNoChange';
    }
    return null;
  }

  protected addFinding(): void {
    this.findings.update(findings => [
      ...findings,
      {
        id: generateUuidV4(),
        title: '',
        severity: 'MAJOR',
        filePath: '',
        explanation: '',
        anchors: [],
      },
    ]);
    this.touch();
  }

  protected updateFinding(index: number, patch: Partial<VpcrExpectedFindingDraft>): void {
    this.findings.update(findings => {
      const next = [...findings];
      next[index] = { ...next[index], ...patch };
      return next;
    });
    this.touch();
  }

  protected updateFindingSeverity(index: number, value: string): void {
    if (isVpcrSeverity(value)) {
      this.findings.update(findings => {
        const next = [...findings];
        next[index] = { ...next[index], severity: value };
        return next;
      });
      this.touch();
    }
  }

  protected removeFinding(index: number): void {
    const removedId = this.findings()[index]?.id;
    this.findings.update(findings => findings.filter((_, i) => i !== index));
    if (removedId !== undefined && this.anchorFindingId() === removedId) {
      // The anchor composer must not keep pointing at a finding that is gone.
      this.anchorFindingId.set('');
    }
    this.touch();
  }

  protected loadExample(): void {
    const sampleFiles = SAMPLE_FILES_BY_LANGUAGE[this.language()];
    this.title.set(this.i18n.t('vpcr.authoring.exampleTitle'));
    this.statement.set(this.i18n.t('vpcr.authoring.exampleStatement'));
    this.conventionsText.set(this.i18n.t('vpcr.authoring.exampleConventions'));
    this.prTitle.set(this.i18n.t('vpcr.authoring.examplePrTitle'));
    this.prDescription.set(this.i18n.t('vpcr.authoring.examplePrDescription'));
    this.prState.set('OPEN');
    this.headBranch.set('feature/discount-policy');
    this.baseBranch.set('develop');
    this.files.set(sampleFiles);
    this.findings.set([
      {
        id: generateUuidV4(),
        title: this.i18n.t('vpcr.authoring.exampleFinding1Title'),
        severity: 'MAJOR',
        filePath: sampleFiles[1].path,
        explanation: this.i18n.t('vpcr.authoring.exampleFinding1Explanation'),
        anchors: [],
      },
      {
        id: generateUuidV4(),
        title: this.i18n.t('vpcr.authoring.exampleFinding2Title'),
        severity: 'SUGGESTION',
        filePath: sampleFiles[2].path,
        explanation: this.i18n.t('vpcr.authoring.exampleFinding2Explanation'),
        anchors: [],
      },
    ]);
    this.previewFiles.set([]);
    this.previewWarnings.set([]);
    this.previewStale.set(false);
    this.hasCurrentPreview.set(false);
    // The example brings findings of its own: the anchor composer starts over with them.
    this.anchorFindingId.set('');
    this.anchorSelection.set(null);
    this.markDirty();
  }

  protected preview(): void {
    if (!this.canWrite() || this.previewing()) return;
    if (this.hasInvalidPrNumber()) {
      this.showProblems(['vpcr.validation.prNumberInvalid']);
      return;
    }
    const problems = vpcrFileProblems(this.files(), this.language());
    if (problems.length) {
      this.showProblems(problems.map(problem => problem.message));
      return;
    }
    this.previewing.set(true);
    this.problemKeys.set([]);
    this.authoringService
      .preview(this.challengeId(), this.request())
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
    if (this.attaching()) return;
    if (!selection || !findingId) {
      this.showProblems(['vpcr.validation.anchorRequired']);
      return;
    }
    const finding = this.findings().find(item => item.id === findingId);
    if (!finding) {
      this.showProblems(['vpcr.validation.anchorRequired']);
      return;
    }
    if (finding.filePath !== selection.filePath) {
      this.showProblems(['vpcr.validation.anchorFileRequired']);
      return;
    }
    this.attaching.set(true);
    this.authoringService
      .anchorPreview(this.challengeId(), {
        content: this.request(),
        anchor: {
          filePath: selection.filePath,
          side: selection.side,
          startLine: selection.startLine,
          endLine: selection.endLine,
        },
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.attaching.set(false)),
      )
      .subscribe({
        next: response => {
          if (!response.valid || !response.fingerprint) {
            this.showProblems(['vpcr.errors.anchor']);
            return;
          }
          if (!this.findings().some(item => item.id === findingId)) {
            // The finding was removed while the preview was in flight: there is nothing to
            // attach to, and saying so beats a success nobody can see.
            this.showProblems(['vpcr.validation.anchorRequired']);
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
    if (this.hasInvalidPrNumber()) {
      this.showProblems(['vpcr.validation.prNumberInvalid']);
      return;
    }
    const problems = vpcrFileProblems(this.files(), this.language());
    if (problems.length) {
      this.showProblems(problems.map(problem => problem.message));
      return;
    }
    this.saving.set(true);
    this.problemKeys.set([]);
    const sentRevision = this.editRevision;
    this.authoringService
      .saveDraft(this.challengeId(), this.request())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: response => {
          const editedWhileSaving = this.editRevision !== sentRevision;
          this.adopt(response, false);
          this.dirty.set(editedWhileSaving);
          if (editedWhileSaving) {
            // The edits made while the request was in flight are not in the answer: the local
            // draft stays the only copy, so it is kept and the form remains unsaved.
            this.localDraftState.set('saving');
          } else {
            this.clearLocalDrafts(response.contentVersionId ?? null);
          }
          this.showMessage('vpcr.authoring.draftSaved', 'success');
          this.authoring.reload();
        },
        error: (error: unknown) => {
          if (httpStatusOf(error) === 409) {
            // The version that arrived is shown before anything is overwritten: the local
            // edits keep the stale version, so a save cannot overwrite the other author's
            // work without the author asking for it.
            this.conflictOpen.set(true);
            this.authoring.reload();
            this.showMessage('vpcr.errors.conflict', 'danger');
            return;
          }
          this.showError(error, 'vpcr.errors.save');
        },
      });
  }

  protected markReady(): void {
    if (!this.canWrite() || this.markingReady() || this.saving()) return;
    if (this.hasInvalidPrNumber()) {
      this.showProblems(['vpcr.validation.prNumberInvalid']);
      return;
    }
    // The service refuses a publication without a title or a statement: say it here, where the
    // author still has both fields in front of them.
    const required: string[] = [];
    if (!this.title().trim()) required.push('vpcr.validation.titleRequired');
    if (!this.statement().trim()) required.push('vpcr.validation.statementRequired');
    if (required.length) {
      this.showProblems(required);
      return;
    }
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
    // Unpublished edits are only on the screen: save them first and publish
    // the saved draft, otherwise the published version would be the stale one.
    if (!this.authoring.hasValue() || this.dirty()) {
      this.saveDraftForReady();
      return;
    }
    this.publishReady();
  }

  private saveDraftForReady(): void {
    this.saving.set(true);
    this.problemKeys.set([]);
    const sentRevision = this.editRevision;
    this.authoringService
      .saveDraft(this.challengeId(), this.request())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: response => {
          const editedWhileSaving = this.editRevision !== sentRevision;
          this.adopt(response, false);
          this.dirty.set(editedWhileSaving);
          if (editedWhileSaving) {
            // Publishing now would drop what was typed while saving: keep it unsaved and let
            // the author publish again once the new edits are in.
            this.localDraftState.set('saving');
            this.showMessage('vpcr.authoring.readyAfterSave', 'warning');
            return;
          }
          this.clearLocalDrafts(response.contentVersionId ?? null);
          this.publishReady();
        },
        error: (error: unknown) => {
          if (httpStatusOf(error) === 409) {
            // The version that arrived is shown before anything is overwritten: the local
            // edits keep the stale version, so a save cannot overwrite the other author's
            // work without the author asking for it.
            this.conflictOpen.set(true);
            this.authoring.reload();
            this.showMessage('vpcr.errors.conflict', 'danger');
            return;
          }
          this.showError(error, 'vpcr.errors.save');
        },
      });
  }

  private publishReady(): void {
    this.markingReady.set(true);
    this.problemKeys.set([]);
    const sentRevision = this.editRevision;
    this.authoringService
      .markReady(this.challengeId())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.markingReady.set(false)),
      )
      .subscribe({
        next: response => {
          const editedWhilePublishing = this.editRevision !== sentRevision;
          this.adopt(response, false);
          this.dirty.set(editedWhilePublishing);
          if (!editedWhilePublishing) {
            this.clearLocalDrafts(response.contentVersionId ?? null);
          }
          this.showMessage('vpcr.authoring.published', 'success');
          // The badge and the READY branch of the local draft read the authoring aggregate:
          // without this read the header stayed on DRAFT and the autosave came back.
          this.authoring.reload();
        },
        error: (error: unknown) => this.showError(error, 'vpcr.errors.ready'),
      });
  }

  protected reload(): void {
    this.authoring.reload();
  }

  canLeave(): boolean {
    // A save or a publish in flight is work the screen still owns: leaving with it running
    // loses the answer, so the confirmation asks first, as it does for unsaved edits.
    return !this.dirty() && !this.saving() && !this.markingReady();
  }

  protected restoreLocalDraft(): void {
    const draft: VpcrAuthoringDraft | null = this.pendingLocalDraft();
    if (!draft) return;
    this.title.set(draft.title);
    this.statement.set(draft.statement);
    this.language.set(draft.language ?? DEFAULT_VPCR_LANGUAGE);
    this.unsupportedLanguage.set(null);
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
    this.markDirty();
    this.invalidatePreview();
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
    this.editRevision += 1;
    this.dirty.set(true);
    this.localDraftState.set('saving');
    this.message.set(null);
    this.problemKeys.set([]);
  }

  private invalidatePreview(): void {
    if (this.previewFiles().length) this.previewStale.set(true);
    this.hasCurrentPreview.set(false);
    this.anchorSelection.set(null);
  }

  /** The PR number as the backend accepts it: a whole positive number, or nothing at all. */
  private prNumberValue(): number | null {
    const raw = this.prNumber().trim();
    if (!raw) return null;
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  /** A PR number that is not a whole positive number: it would travel as null or as a 400. */
  private hasInvalidPrNumber(): boolean {
    return this.prNumber().trim() !== '' && this.prNumberValue() === null;
  }

  private request(): VpcrReviewChallengeRequest {
    return {
      title: this.title().trim() || null,
      statement: this.statement().trim() || null,
      pullRequest: {
        number: this.prNumberValue(),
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
      lockVersion: this.lockVersion(),
      files: this.files().map(file => ({
        ...file,
        path: file.path.trim(),
      })),
      expectedFindings: this.findings().map(finding => ({
        title: finding.title.trim(),
        severity: finding.severity,
        filePath: finding.filePath.trim(),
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

  /**
   * Takes the version that arrived while the author was editing: the local edits give way
   * to it, and nothing was overwritten without the author asking for it.
   */
  protected takeIncomingVersion(): void {
    const response = this.authoring.value();
    if (!response) return;
    this.adopt(response, true);
    this.conflictOpen.set(false);
    this.showMessage('vpcr.errors.conflictResolved', 'info');
  }

  /**
   * Clears everything that belonged to the challenge that was open before: its edits, its
   * preview, its local draft and its messages. The content of the new challenge arrives with
   * the next response, adopted over this empty form.
   */
  private resetForm(): void {
    this.files.set([]);
    this.findings.set([]);
    this.previewFiles.set([]);
    this.previewWarnings.set([]);
    this.previewStale.set(false);
    this.hasCurrentPreview.set(false);
    this.anchorSelection.set(null);
    this.anchorFindingId.set('');
    this.anchorSide.set('NEW');
    this.problemKeys.set([]);
    this.message.set(null);
    this.messageTone.set('info');
    this.dirty.set(false);
    this.editRevision = 0;
    this.pendingLocalDraft.set(null);
    this.localDraftMessage.set(null);
    this.localDraftState.set('idle');
    this.loadedDraftKey = null;
    this.checkedDraftKey.set(null);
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
    if (!overwrite) return;
    this.title.set(response.title ?? '');
    this.statement.set(response.statement ?? '');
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
              anchor.fingerprint !== null &&
              // A stale anchor no longer matches the content: adopting it would offer the author
              // an anchor the service refuses on the next save.
              anchor.stale !== true,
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

  private clearLocalDrafts(contentVersionId: string | null): void {
    const keys = new Set([
      this.loadedDraftKey,
      this.authoringDraftKey(),
      vpcrAuthoringDraftKey(this.challengeId(), contentVersionId),
    ]);
    let cleared = true;
    for (const key of keys) {
      if (key && !clearVpcrAuthoringDraft(key)) cleared = false;
    }
    this.pendingLocalDraft.set(null);
    this.localDraftState.set('idle');
    this.localDraftMessage.set(cleared ? null : 'vpcr.localDraft.storageError');
    const nextKey = vpcrAuthoringDraftKey(this.challengeId(), contentVersionId);
    this.loadedDraftKey = nextKey;
    this.checkedDraftKey.set(nextKey);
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
    this.message.set(this.describeError(error, fallbackKey));
    this.messageTone.set('danger');
  }

  /**
   * The agreed text of the failure: the VPCR codes first, and the translated message the error
   * already carries otherwise, which words a validation refusal with the dictionaries' own
   * sentences instead of a generic "check the fields".
   */
  private describeError(error: unknown, fallbackKey: string): string {
    const key = vpcrErrorKey(error, fallbackKey);
    if (key !== fallbackKey) return this.i18n.t(key);
    if (error instanceof ApiError && error.message) return error.message;
    return this.i18n.t(fallbackKey);
  }

  private capitalize(value: string): string {
    return value.charAt(0) + value.slice(1).toLowerCase();
  }
}
