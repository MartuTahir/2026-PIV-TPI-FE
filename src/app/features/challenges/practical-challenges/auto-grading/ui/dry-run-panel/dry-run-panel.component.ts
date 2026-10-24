import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDataList,
  GenericDisclosure,
  GenericStatusIcon,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { I18nParams } from '../../../../../../core/i18n/i18n.models';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { AUTO_GRADING_HELP_TOPICS } from '../../help-topics';
import { DryRunError } from '../../data-access/dry-run/dry-run-error';
import { DryRunResult } from '../../data-access/dry-run/dry-run.models';
import { DryRunDisabledReason, DryRunPhase } from '../../data-access/dry-run/dry-run.store-slice';
import { PublishState } from '../../data-access/publish-state';
import { DryRunSuiteView } from '../../data-access/dry-run/join-suites';

/**
 * Tone of a status line; it picks the kit icon next to the text.
 */
type StatusTone = 'info' | 'success' | 'warning' | 'danger';

/**
 * Status of the dry-run as an icon plus a translated text, never a color alone.
 */
interface StatusLine {
  readonly tone: StatusTone;
  readonly key: string;
  readonly params?: I18nParams;
}

/**
 * A problem or a long wait, with an optional way to continue.
 */
interface Notice {
  readonly tone: 'warning' | 'danger';
  readonly titleKey: string;
  readonly bodyKey?: string;
  readonly params?: I18nParams;
  /** Whether the notice offers to continue with the same dry-run. */
  readonly resumeKey?: string;
}

let nextPanelId = 0;

/**
 * Part of the request a validation error names. The Sandbox sends the field with its wire name
 * (`grading_config`, `source.sha`) and an English detail, so neither is shown as it is.
 * @param field field of the first problem error, when there is one
 * @returns the dictionary suffix that explains it
 */
function validationTarget(field: string | undefined): 'gradingConfig' | 'target' | 'generic' {
  const name = (field ?? '').replace(/_/g, '').toLowerCase();
  if (name.startsWith('gradingconfig')) {
    return 'gradingConfig';
  }
  return name.startsWith('source') || name.startsWith('tests') ? 'target' : 'generic';
}

/**
 * Presentational "3. Probar y publicar" panel (HU-9.2-T8): the dry-run button with the reason it
 * is disabled as visible text, the status of the run and the result per suite. One polite live
 * region announces the status text, which only changes when the phase does.
 */
@Component({
  selector: 'app-dry-run-panel',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDataList,
    GenericDisclosure,
    GenericStatusIcon,
    GenericText,
    GenericTitle,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dry-run-panel.component.html',
  styleUrl: './dry-run-panel.component.css',
})
export class DryRunPanelComponent {
  private readonly i18n = inject(I18nPort);

  private readonly panelId = nextPanelId++;
  /** Id of the section title, unique per instance. */
  readonly titleId = `dry-run-panel-${this.panelId}-title`;
  protected readonly help = AUTO_GRADING_HELP_TOPICS;
  /** Id of the disabled reason, which describes the button. */
  readonly reasonId = `dry-run-panel-${this.panelId}-reason`;
  /** Id of the reason publishing is blocked, which describes the publish button. */
  readonly publishReasonId = `dry-run-panel-${this.panelId}-publish-reason`;

  readonly phase = input<DryRunPhase>('idle');
  readonly disabledReason = input<DryRunDisabledReason | null>(null);
  readonly remainingSeconds = input(0);
  readonly result = input<DryRunResult | null>(null);
  readonly suites = input<readonly DryRunSuiteView[]>([]);
  readonly error = input<DryRunError | null>(null);
  /** Whether the result belongs to a `grading.yml` other than the one in the form now. */
  readonly stale = input(false);
  /** Whether there is a dry-run to keep waiting for. */
  readonly canResume = input(false);
  /** Whether the last run scored full marks on the current form, which unlocks publishing. */
  readonly canPublish = input(false);
  /** Outcome of the last publish, written back by the authoring page. */
  readonly publishState = input<PublishState>('idle');

  /** The teacher asks to run the model solution (not named `start`, a native DOM event). */
  readonly run = output<void>();
  /** The teacher asks to keep waiting for the same dry-run. */
  readonly keepWaiting = output<void>();
  /** The teacher asks to publish the correction. */
  readonly publish = output<void>();

  readonly inFlight = computed(() => this.disabledReason() === 'inFlight');

  readonly publishing = computed(() => this.publishState() === 'publishing');

  /** Label of the publish button, which follows the state of the last publish. */
  readonly publishLabelKey = computed(() => {
    switch (this.publishState()) {
      case 'publishing':
        return 'autoGrading.dryRun.publish.publishing';
      case 'published':
        return 'autoGrading.dryRun.publish.published';
      default:
        return 'autoGrading.dryRun.publish.action';
    }
  });

  /** Why the button is disabled; an in-flight run is explained by the status instead. */
  readonly reasonKey = computed(() => {
    const reason = this.disabledReason();
    return reason === null || reason === 'inFlight'
      ? null
      : `autoGrading.dryRun.disabled.${reason}`;
  });

  /** Parameters for the disabled reason text (e.g. countdown seconds). */
  readonly reasonParams = computed<I18nParams | undefined>(() => {
    const reason = this.disabledReason();
    if (reason === 'rateLimited' || reason === 'inProgress') {
      return { seconds: this.remainingSeconds() };
    }
    return undefined;
  });

  readonly statusLine = computed<StatusLine | null>(() => {
    switch (this.phase()) {
      case 'submitting':
        return { tone: 'info', key: 'autoGrading.dryRun.status.submitting' };
      case 'polling':
        return this.result()?.status === 'RUNNING'
          ? { tone: 'info', key: 'autoGrading.dryRun.status.running' }
          : { tone: 'info', key: 'autoGrading.dryRun.status.queued' };
      case 'done':
        return this.finishedLine(this.result());
      default:
        return null;
    }
  });

  readonly notice = computed<Notice | null>(() => {
    const phase = this.phase();
    if (phase === 'timedOut') {
      return {
        tone: 'warning',
        titleKey: 'autoGrading.dryRun.timedOut.title',
        bodyKey: 'autoGrading.dryRun.timedOut.description',
        resumeKey: 'autoGrading.dryRun.timedOut.resume',
      };
    }
    const error = this.error();
    return phase === 'failed' && error ? this.errorNotice(error) : null;
  });

  /** The result is from an older configuration only once it is shown. */
  readonly showStale = computed(() => this.stale() && this.phase() === 'done');

  /**
   * Asks to run and moves the focus to the status, since the button is disabled while the run is
   * in flight and a disabled element cannot keep the focus.
   * @param status live region with the status of the run
   */
  startRun(status: HTMLElement): void {
    this.run.emit();
    status.focus();
  }

  /**
   * Title of a suite: the name of its card, or a localized label when the card was removed. Never
   * the technical suite id (UUID-009).
   * @param suite suite to name
   * @returns the title
   */
  suiteName(suite: DryRunSuiteView): string {
    this.i18n.lang();
    return suite.name ?? this.i18n.t('autoGrading.dryRun.suite.unnamed');
  }

  /**
   * Summary line of a suite: points, tests and status, in text.
   * @param suite suite to describe
   * @returns the translated summary
   */
  suiteSummary(suite: DryRunSuiteView): string {
    this.i18n.lang();
    const parts: string[] = [];
    if (suite.earned !== null && suite.max !== null) {
      parts.push(
        this.i18n.t('autoGrading.dryRun.suite.points', { earned: suite.earned, max: suite.max }),
      );
    }
    if (suite.passedTests !== null && suite.totalTests !== null) {
      parts.push(
        this.i18n.t('autoGrading.dryRun.suite.tests', {
          passed: suite.passedTests,
          total: suite.totalTests,
        }),
      );
    }
    parts.push(this.label('autoGrading.dryRun.suite.status', suite.status));
    return parts.join(' · ');
  }

  /**
   * Label–value pairs of a suite: each test and how it ended.
   * @param suite suite to list
   * @returns the items of the data list
   */
  testItems(suite: DryRunSuiteView): { label: string; value: string }[] {
    this.i18n.lang();
    return suite.tests.map(test => ({
      label: test.name,
      value: this.label('autoGrading.dryRun.test', test.status),
    }));
  }

  /**
   * Text of a notice.
   * @param notice notice to describe
   * @returns the translated body, or an empty text when the notice has none
   */
  noticeBody(notice: Notice): string {
    this.i18n.lang();
    return notice.bodyKey ? this.i18n.t(notice.bodyKey, notice.params) : '';
  }

  private finishedLine(result: DryRunResult | null): StatusLine | null {
    if (result === null) {
      return null;
    }
    switch (result.status) {
      case 'COMPLETED':
        return this.completedLine(result);
      case 'TIMEOUT':
        return { tone: 'warning', key: 'autoGrading.dryRun.status.timeout' };
      case 'MEMORY_LIMIT':
        return { tone: 'warning', key: 'autoGrading.dryRun.status.memoryLimit' };
      case 'INTERNAL_ERROR':
        return { tone: 'danger', key: 'autoGrading.dryRun.status.internalError' };
      default:
        return null;
    }
  }

  private completedLine(result: DryRunResult): StatusLine {
    if (result.compilation?.status === 'FAILED') {
      return { tone: 'danger', key: 'autoGrading.dryRun.status.compilationFailed' };
    }
    if (!result.score) {
      return { tone: 'info', key: 'autoGrading.dryRun.status.completedNoScore' };
    }
    const { earned, max } = result.score;
    return {
      tone: earned >= max ? 'success' : 'warning',
      key: 'autoGrading.dryRun.status.completed',
      params: { earned, max },
    };
  }

  private errorNotice(error: DryRunError): Notice {
    switch (error.kind) {
      case 'validation':
        return {
          tone: 'danger',
          titleKey: 'autoGrading.dryRun.error.validation',
          bodyKey: `autoGrading.dryRun.error.validationBody.${validationTarget(error.field)}`,
        };
      case 'permission':
        return { tone: 'danger', titleKey: 'autoGrading.dryRun.error.permission' };
      case 'rateLimited':
        return error.retryAfterSeconds === undefined
          ? {
              tone: 'warning',
              titleKey: 'autoGrading.dryRun.error.rateLimited',
              bodyKey: 'autoGrading.dryRun.error.rateLimitedBody',
            }
          : {
              tone: 'warning',
              titleKey: 'autoGrading.dryRun.error.rateLimited',
              bodyKey: 'autoGrading.dryRun.error.rateLimitedWait',
              params: { seconds: error.retryAfterSeconds },
            };
      case 'poll':
        return {
          tone: 'danger',
          titleKey: 'autoGrading.dryRun.error.poll',
          bodyKey: 'autoGrading.dryRun.error.pollBody',
          ...(this.canResume() && { resumeKey: 'autoGrading.dryRun.error.pollRetry' }),
        };
      default:
        return { tone: 'danger', titleKey: 'autoGrading.dryRun.error.unavailable' };
    }
  }

  /**
   * Translates a status code, falling back to the code itself when the Sandbox adds a new one.
   * @param prefix dictionary group of the code
   * @param code status code as the Sandbox sends it
   * @returns the translated label
   */
  private label(prefix: string, code: string): string {
    const key = `${prefix}.${code}`;
    return this.i18n.has(key) ? this.i18n.t(key) : code;
  }
}
