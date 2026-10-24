import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEditView,
  GenericEmptyState,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';

import { languageDefinition } from '../../../data-access/language-registry';
import { AUTO_GRADING_HELP_TOPICS } from '../../help-topics';
import { LeaveConfirmable } from '../../../../data-access/unsaved-changes.guard';
import { WorkspaceFileDto } from '../../../data-access/practical-challenges.models';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { TestCard } from '../../data-access/cards/test-card.model';
import {
  compileGradingYaml,
  compileSuitesYaml,
} from '../../data-access/compile/compile-grading-yaml';
import {
  GradingYamlParseError,
  patchGradingExecution,
  patchGradingSuites,
} from '../../data-access/grading-yaml.util';
import { errorsForTarget } from '../../data-access/validation/field-error-map';
import {
  ExecutionServerErrorField,
  ServerFieldError,
} from '../../data-access/validation/grading-validation.models';
import { serverErrorsText } from '../../data-access/validation/server-error-text';
import { ExecutionLimitsFormComponent } from '../../ui/execution-limits-form/execution-limits-form.component';
import { TestsScope } from '../../data-access/execution-target/execution-target.models';
import { ExecutionTargetKind } from '../../data-access/execution-target/execution-target.models';
import { ExecutionTargetStore } from '../../data-access/execution-target/execution-target.store';
import { PublishState } from '../../data-access/publish-state';
import { DryRunSectionComponent } from '../dry-run-section/dry-run-section.component';
import { ValidationErrorsComponent } from '../../ui/validation-errors/validation-errors.component';
import { GradingYamlPanelComponent } from '../../ui/grading-yaml-panel/grading-yaml-panel.component';
import { TestCardsSectionComponent } from '../test-cards-section/test-cards-section.component';

/** Profile and limits of the form at the moment it was opened. */
/** The CIs the Sandbox can send a grading job to. */
const TARGET_KINDS: readonly ExecutionTargetKind[] = ['JENKINS', 'GITHUB_ACTIONS'];

interface LimitsSnapshot {
  readonly target: string;
  readonly profileId: string | null;
  readonly timeoutSec: number | null;
  readonly memoryMb: number | null;
}

/**
 * Container page for the "Ejecución y límites" step of practical challenge authoring (HU-8.1).
 *
 * Coordinates loading and error states from `AutoGradingStore` and passes domain data
 * down to the presentational `ExecutionLimitsFormComponent` and the test cards section (HU-8.3).
 */
@Component({
  selector: 'app-auto-grading-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericEditView,
    GenericEmptyState,
    GenericSkeleton,
    GenericTitle,
    HelpHintComponent,
    DryRunSectionComponent,
    ExecutionLimitsFormComponent,
    GradingYamlPanelComponent,
    OverlayFocusDirective,
    TestCardsSectionComponent,
    TPipe,
    ValidationErrorsComponent,
  ],
  providers: [ExecutionTargetStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auto-grading-page.component.html',
  styleUrl: './auto-grading-page.component.css',
})
export class AutoGradingPageComponent implements OnDestroy, LeaveConfirmable {
  readonly store = inject(AutoGradingStore);
  readonly executionTarget = inject(ExecutionTargetStore);
  private readonly i18n = inject(I18nPort);
  protected readonly help = AUTO_GRADING_HELP_TOPICS;

  readonly challengeId = input<string | null>(null);
  readonly languageCode = input('JAVA');
  /** Class/method card selectors parse JUnit; other languages author file tests in the template. */
  readonly javaTestSelectors = computed(
    () => languageDefinition(this.languageCode()).javaTestSelectors,
  );
  readonly gradingYaml = input<string | null>(null);
  /**
   * `tests/grading.yml` as the branch already has it committed, or null when the challenge
   * has no grading file yet. The "Ver YAML y cambios" panel compares the working copy
   * against it; with null, the panel explains that there is nothing to compare against.
   */
  readonly publishedGradingYaml = input<string | null>(null);
  /** Working copy of the template files; the tests section reads its test classes from them. */
  readonly testFiles = input<readonly WorkspaceFileDto[]>([]);
  /** Outcome of the last publish, which the authoring page owns and writes back. */
  readonly publishState = input<PublishState>('idle');
  /** Repository and path of the tests of the challenge; without it there is no target to pick. */
  readonly testsScope = input<TestsScope | null>(null);
  readonly gradingYamlChange = output<string>();
  /** Asks the authoring page to publish the correction, once a full-score dry-run unlocked it. */
  readonly publish = output<void>();

  readonly patchError = signal(false);
  /** Values of the limits form when it was opened; `null` while the form is closed. */
  private readonly limitsSnapshot = signal<LimitsSnapshot | null>(null);
  /** CI chosen in the form, saved with the rest when the teacher presses Guardar. */
  readonly draftTarget = signal('');
  /** The two CIs a challenge can run on; one is disabled when no active target runs on it. */
  readonly targetOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    if (this.executionTarget.availableTargets().length === 0) {
      return [];
    }
    const locked = this.executionTarget.locked();
    return TARGET_KINDS.map(kind => ({
      value: kind,
      label: this.i18n.t(`autoGrading.target.kind.${kind}`),
      disabled: locked || this.executionTarget.targetOfKind(kind) === null,
    }));
  });
  /** Name of the target jobs go to now, for the summary; null until the assignment is loaded. */
  readonly targetSummary = computed(() => {
    this.i18n.lang();
    const effective = this.executionTarget.effectiveTarget();
    if (effective === null) {
      return null;
    }
    const assigned = this.executionTarget.assignment()?.assignedTargetId != null;
    return assigned
      ? effective.name
      : this.i18n.t('autoGrading.target.summaryDefault', { name: effective.name });
  });
  readonly targetLockedReason = computed(() =>
    this.executionTarget.locked() ? this.i18n.t('autoGrading.target.locked') : '',
  );
  readonly targetError = computed(() => {
    switch (this.executionTarget.saveStatus()) {
      case 'failed':
        return this.i18n.t('autoGrading.target.saveFailed');
      case 'locked':
        return this.i18n.t('autoGrading.target.locked');
      case 'unavailable':
        return this.i18n.t('autoGrading.target.unavailable');
      default:
        return '';
    }
  });
  readonly editingLimits = computed(() => this.limitsSnapshot() !== null);
  /** Whether the profile or a limit differs from what it was when the form was opened. */
  readonly limitsDirty = computed(() => {
    const snapshot = this.limitsSnapshot();
    return (
      snapshot !== null &&
      (snapshot.profileId !== this.store.selectedProfileId() ||
        snapshot.timeoutSec !== this.store.timeoutSec() ||
        snapshot.memoryMb !== this.store.memoryMb() ||
        snapshot.target !== this.draftTarget())
    );
  });
  readonly yamlDrawerOpen = signal(false);
  readonly selectedProfile = computed(
    () => this.store.profiles().find(p => p.id === this.store.selectedProfileId()) ?? null,
  );
  readonly timeoutMax = computed(() => this.selectedProfile()?.limits.maxTimeoutSec ?? null);
  readonly memoryMax = computed(() => this.selectedProfile()?.limits.maxMemoryMb ?? null);
  readonly selectedProfileName = computed(
    () =>
      this.store.profiles().find(p => p.id === this.store.selectedProfileId())?.displayName ?? null,
  );
  readonly isYamlInvalid = computed(() => this.store.yamlInvalid() || this.patchError());

  /** Sandbox errors of each control of section 1 (HU-8.3-T9). */
  readonly executionErrors = computed(() => {
    const errors = this.store.validation().errors;
    const of = (field: ExecutionServerErrorField): ServerFieldError[] =>
      errorsForTarget(errors, { kind: 'execution', field });
    return { profile: of('profile'), timeoutSec: of('timeoutSec'), memoryMb: of('memoryMb') };
  });

  /** The same errors as text, for the controls of the limits form. */
  readonly executionErrorTexts = computed(() => {
    this.i18n.lang();
    const { profile, timeoutSec, memoryMb } = this.executionErrors();
    return {
      profile: serverErrorsText(this.i18n, profile),
      timeoutSec: serverErrorsText(this.i18n, timeoutSec),
      memoryMb: serverErrorsText(this.i18n, memoryMb),
    };
  });

  private lastEmittedYaml: string | null = null;
  /**
   * Suites last read from or written to `gradingYaml`. A card change that leaves them equal (for
   * example collapsing a card) is not written back.
   */
  private writtenSuites: string | null = null;

  constructor() {
    let previousId: string | null | undefined = undefined;

    effect(() => {
      const currentId = this.challengeId();
      if (previousId !== undefined && currentId === previousId) {
        return;
      }
      previousId = currentId;
      untracked(() => {
        this.patchError.set(false);
        this.store.reset();
        this.store.setChallengeId(currentId);
        this.store.setLanguage(this.languageCode());
        this.applyGradingYaml(this.gradingYaml());
        this.store.loadProfiles();
      });
    });

    let previousYaml: string | null | undefined = undefined;
    effect(() => {
      const yaml = this.gradingYaml();
      if (previousYaml === undefined) {
        previousYaml = yaml;
        return;
      }
      if (yaml !== previousYaml) {
        previousYaml = yaml;
        this.patchError.set(false);
        // The echo of our own emit is consumed once, so a later return to that text reloads.
        const isEcho = yaml === this.lastEmittedYaml;
        this.lastEmittedYaml = null;
        if (!isEcho) {
          untracked(() => {
            this.applyGradingYaml(yaml);
          });
        }
        // Read-only: the Sandbox validation of the current text never rewrites it (HU-8.3-T9).
        untracked(() => this.store.gradingYamlChanged(yaml));
      }
    });

    effect(() => {
      const cards = this.store.cards();
      untracked(() => this.emitCards(cards));
    });

    effect(() => {
      const scope = this.testsScope();
      untracked(() =>
        scope === null ? this.executionTarget.reset() : this.executionTarget.load(scope),
      );
    });
  }

  ngOnDestroy(): void {
    this.patchError.set(false);
    this.store.reset();
  }

  /** Opens the limits form below the summary, remembering the values Cancel puts back. */
  openLimitsEditor(): void {
    this.draftTarget.set(this.executionTarget.effectiveKind() ?? '');
    this.limitsSnapshot.set({
      target: this.draftTarget(),
      profileId: this.store.selectedProfileId(),
      timeoutSec: this.store.timeoutSec(),
      memoryMb: this.store.memoryMb(),
    });
  }

  /** Puts back the values the form had when it was opened and closes it. */
  cancelLimitsEditing(): void {
    const snapshot = this.limitsSnapshot();
    if (snapshot !== null) {
      this.restoreLimits(snapshot);
      this.draftTarget.set(snapshot.target);
    }
    this.limitsSnapshot.set(null);
  }

  /** Records the CI the teacher picked in the form. */
  onTargetChange(value: string): void {
    this.draftTarget.set(value);
  }

  /**
   * Closes the form. The profile and the limits were already applied to the configuration as they
   * were made; the target is the only part saved now, and the form stays open if that fails.
   */
  saveLimitsEditing(): void {
    this.applyTarget(() => this.limitsSnapshot.set(null));
  }

  /**
   * Publishes the correction (HU-10.3-T6). A target picked in the form and not saved yet is
   * assigned first, and the publish only goes on once the Sandbox accepted it: a refusal keeps the
   * form open with its reason and publishes nothing.
   */
  requestPublish(): void {
    this.applyTarget(() => {
      this.limitsSnapshot.set(null);
      this.publish.emit();
    });
  }

  /**
   * Saves the CI chosen in the form when it differs from the one the form opened with.
   * @param onSettled runs once there is nothing left to save, right away when nothing changed
   */
  private applyTarget(onSettled: () => void): void {
    const scope = this.testsScope();
    const snapshot = this.limitsSnapshot();
    if (scope === null || snapshot === null || snapshot.target === this.draftTarget()) {
      onSettled();
      return;
    }
    const target = this.executionTarget.targetOfKind(this.draftTarget() as ExecutionTargetKind);
    if (target === null) {
      return;
    }
    // Choosing the CI of the default target goes back to the default instead of pinning it.
    this.executionTarget.assign(scope, target.isDefault ? null : target.id, saved => {
      if (saved) {
        onSettled();
      }
    });
  }

  onProfileChange(profileId: string): void {
    this.store.clearServerErrors({ kind: 'execution', field: 'profile' });
    const previous = this.store.selectedProfileId();
    this.store.selectProfile(profileId);
    this.emitPatch(() => {
      if (previous) {
        this.store.selectProfile(previous);
      }
    });
  }

  onTimeoutChange(timeoutSec: number): void {
    this.store.clearServerErrors({ kind: 'execution', field: 'timeoutSec' });
    const previous = this.store.timeoutSec();
    this.store.setTimeoutSec(timeoutSec);
    this.emitPatch(() => {
      if (previous !== null) {
        this.store.setTimeoutSec(previous);
      }
    });
  }

  onMemoryChange(memoryMb: number): void {
    this.store.clearServerErrors({ kind: 'execution', field: 'memoryMb' });
    const previous = this.store.memoryMb();
    this.store.setMemoryMb(memoryMb);
    this.emitPatch(() => {
      if (previous !== null) {
        this.store.setMemoryMb(previous);
      }
    });
  }

  /** The profile goes first: choosing one resets the limits to what it allows. */
  private restoreLimits(snapshot: LimitsSnapshot): void {
    if (snapshot.profileId !== null && snapshot.profileId !== this.store.selectedProfileId()) {
      this.onProfileChange(snapshot.profileId);
    }
    if (snapshot.timeoutSec !== null && snapshot.timeoutSec !== this.store.timeoutSec()) {
      this.onTimeoutChange(snapshot.timeoutSec);
    }
    if (snapshot.memoryMb !== null && snapshot.memoryMb !== this.store.memoryMb()) {
      this.onMemoryChange(snapshot.memoryMb);
    }
  }

  private applyGradingYaml(yaml: string | null): void {
    this.store.applyGradingYaml(yaml);
    this.writtenSuites = suitesOf(this.store.cards());
  }

  /**
   * Writes the cards to `gradingYaml`: only its `suites` when the file exists, the whole compiled file
   * otherwise. The compiler stays the single place that writes a suite. Skipped when their suites
   * did not change (cards just loaded, a collapsed card), before a profile is selected, and when the
   * file is invalid or not editable as cards, so opening the tab never marks the template as modified.
   * @param cards current cards of the store
   */
  private emitCards(cards: readonly TestCard[]): void {
    const profileId = this.store.selectedProfileId();
    const suites = suitesOf(cards);
    if (suites === this.writtenSuites || this.isYamlInvalid() || this.store.suitesUnsupported()) {
      return;
    }
    const current = this.gradingYaml();
    let compiled: string;
    if (current !== null && current.trim() !== '') {
      compiled = patchGradingSuites(current, compileSuitesYaml(cards));
    } else if (profileId) {
      compiled = compileGradingYaml({
        profileId,
        timeoutSec: this.store.timeoutSec(),
        memoryMb: this.store.memoryMb(),
        cards,
      });
    } else {
      // Compiling a new file needs a profile; patching an existing one does not.
      return;
    }
    if (compiled === current) {
      return;
    }
    this.writtenSuites = suites;
    this.lastEmittedYaml = compiled;
    this.gradingYamlChange.emit(compiled);
  }

  private emitPatch(revert: () => void): void {
    const profile = this.store.selectedProfileId();
    const timeoutSec = this.store.timeoutSec();
    const memoryMb = this.store.memoryMb();
    if (!profile || timeoutSec === null || memoryMb === null) {
      return;
    }
    const currentYaml = this.gradingYaml();
    try {
      const patched = patchGradingExecution(currentYaml, {
        profile,
        timeoutSec,
        memoryMb,
      });
      this.lastEmittedYaml = patched;
      this.patchError.set(false);
      this.gradingYamlChange.emit(patched);
    } catch (error) {
      if (error instanceof GradingYamlParseError) {
        revert();
        this.patchError.set(true);
        return;
      }
      throw error;
    }
  }

  /**
   * Always true: every change is emitted through `gradingYamlChange` into the draft of the
   * authoring page, whose leave guard and "Guardar" own the unsaved changes (HU-8.3-T13).
   */
  canLeave(_targetUrl?: string): boolean {
    return true;
  }
}

/**
 * The fields of the cards that `grading.yml` stores, in card order; client-only state is left out.
 * @param cards cards of the store
 * @returns a comparable text of their suites
 */
function suitesOf(cards: readonly TestCard[]): string {
  return JSON.stringify(
    cards.map(card => [
      card.typeId,
      card.name,
      card.id,
      card.points,
      card.scoring,
      card.visibility,
      card.className,
      card.methods,
    ]),
  );
}
