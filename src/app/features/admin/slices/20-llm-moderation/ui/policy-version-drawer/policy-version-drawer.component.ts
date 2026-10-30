import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { categoryLabel, severityLabel, severityTone } from '../../data-access/moderation-labels';
import {
  CORPUS_LIMITS,
  CorpusCategory,
  NOT_A_VIOLATION,
  Threshold,
} from '../../data-access/moderation.models';
import { categoryMapProblems, thresholdProblems } from '../../data-access/policy-draft';
import { focusFirstInvalid } from '../focus-first-invalid';

const L = 'admin.moderation.policy.newVersion';

/** What the form hands back to the page. */
export interface VersionFormValue {
  readonly categoryMap: Readonly<Record<string, string>>;
  readonly thresholds: Readonly<Record<string, Threshold>>;
  readonly reason: string;
}

/** A threshold while being typed: text, so a half-written number is not lost. */
interface ThresholdRow {
  readonly provider: string;
  readonly media: string;
  readonly alta: string;
  /** Whether the value comes from this session's calibration. */
  readonly calibrated: boolean;
}

/**
 * Saves a new policy version without activating it: the score thresholds of each provider
 * (prefilled with the calibration's recommendation) and the category map, the human decision of
 * which provider category each corpus category is, or that it is not a violation. The provider
 * category severities are derived from the map by the page, so they never contradict the corpus.
 */
@Component({
  selector: 'app-policy-version-drawer',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './policy-version-drawer.component.html',
  styleUrl: './policy-version-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PolicyVersionDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly categories = input.required<readonly CorpusCategory[]>();
  readonly initialMap = input.required<Readonly<Record<string, string>>>();
  readonly initialThresholds = input.required<Readonly<Record<string, Threshold>>>();
  /** Providers whose thresholds come from the calibration run in this session. */
  readonly calibratedProviders = input<readonly string[]>([]);
  readonly targets = input.required<readonly string[]>();
  /** Version the map and thresholds were copied from, `null` for the shipped defaults. */
  readonly basedOn = input<number | null>(null);
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  constructor() {
    // A failed save is reported at the end of a long form: bring it into view.
    effect(() => {
      if (!this.error()) return;
      setTimeout(() =>
        this.host.nativeElement
          .querySelector('.save-error')
          ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      );
    });
  }

  readonly saved = output<VersionFormValue>();
  readonly closed = output<void>();

  readonly limit = CORPUS_LIMITS.reason;
  readonly none = NOT_A_VIOLATION;

  readonly map = linkedSignal<Record<string, string>>(() => ({ ...this.initialMap() }));
  readonly thresholdRows = linkedSignal<ThresholdRow[]>(() =>
    Object.entries(this.initialThresholds())
      .sort(([a], [b]) => (a === 'default' ? 1 : b === 'default' ? -1 : a.localeCompare(b)))
      .map(([provider, value]) => ({
        provider,
        media: String(value.media),
        alta: String(value.alta),
        calibrated: this.calibratedProviders().includes(provider),
      })),
  );
  readonly reason = signal('');
  readonly submitted = signal(false);

  readonly targetOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t(`${L}.pickTarget`), disabled: true },
    { value: NOT_A_VIOLATION, label: this.i18n.t('admin.moderation.policy.map.none') },
    ...this.targets().map(target => ({ value: target, label: target })),
  ]);

  readonly rows = computed(() =>
    this.categories()
      .slice()
      .sort((a, b) => rank(b.severity) - rank(a.severity) || a.category.localeCompare(b.category))
      .map(item => ({
        ...item,
        label: categoryLabel(this.i18n, item.category),
        severityText: severityLabel(this.i18n, item.severity),
        tone: severityTone(item.severity),
      })),
  );

  readonly thresholds = computed<Record<string, Threshold>>(() => {
    const out: Record<string, Threshold> = {};
    for (const row of this.thresholdRows()) {
      out[row.provider] = { media: Number(row.media), alta: Number(row.alta) };
    }
    return out;
  });

  readonly mapProblems = computed(() => categoryMapProblems(this.map(), this.categories()));
  readonly thresholdIssues = computed(() => thresholdProblems(this.thresholds()));

  /** Problem of each category, shown under its select once the admin tried to save. */
  readonly mapErrors = computed<Record<string, string>>(() => {
    const errors: Record<string, string> = {};
    if (!this.submitted()) return errors;
    for (const problem of this.mapProblems()) {
      errors[problem.category] =
        problem.kind === 'notUnanimous'
          ? this.i18n.t(`${L}.errors.notUnanimous`, {
              target: problem.target,
              other: categoryLabel(this.i18n, problem.other),
            })
          : this.i18n.t(`${L}.errors.${problem.kind}`);
    }
    return errors;
  });

  readonly thresholdErrors = computed<Record<string, string>>(() => {
    const errors: Record<string, string> = {};
    if (!this.submitted()) return errors;
    for (const problem of this.thresholdIssues()) {
      errors[problem.provider] = this.i18n.t(`${L}.errors.threshold.${problem.kind}`);
    }
    return errors;
  });

  readonly reasonError = computed(() =>
    this.submitted() && !this.reason().trim()
      ? this.i18n.t('admin.moderation.dialog.reasonRequired')
      : '',
  );

  readonly problemCount = computed(
    () =>
      this.mapProblems().length + this.thresholdIssues().length + (this.reason().trim() ? 0 : 1),
  );

  setTarget(category: string, target: string): void {
    this.map.update(map => ({ ...map, [category]: target }));
  }

  setThreshold(provider: string, field: 'media' | 'alta', value: string): void {
    this.thresholdRows.update(rows =>
      rows.map(row => (row.provider === provider ? { ...row, [field]: value } : row)),
    );
  }

  save(): void {
    this.submitted.set(true);
    if (this.problemCount() > 0) {
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    this.saved.emit({
      categoryMap: this.map(),
      thresholds: this.thresholds(),
      reason: this.reason().trim(),
    });
  }
}

function rank(severity: string): number {
  return severity === 'HIGH' ? 2 : severity === 'MEDIUM' ? 1 : 0;
}
