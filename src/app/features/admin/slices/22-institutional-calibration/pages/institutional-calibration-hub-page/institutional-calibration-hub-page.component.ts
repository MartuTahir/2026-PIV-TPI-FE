import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericIconName,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { AuthoringMode } from '../../../../../course-calibration/data-access/authoring-flow.store';
import { CALIBRATION_HELP } from '../../../../../course-calibration/help-topics';
import {
  AuthoringStartModalComponent,
  ExistingRubricOption,
  StartSource,
} from '../../../../../course-calibration/ui/authoring-start-modal/authoring-start-modal.component';
import { isMissingProfile } from '../../../../data-access/calibration-facade';
import { InstitutionalGoldenSetsService } from '../../../12-golden-set-cases/data-access/institutional-golden-sets.service';
import { CalibrationProfileService } from '../../../12-golden-set-profile/data-access/calibration-profile.service';
import { toEvaluatorCandidate } from '../../../13-golden-set-runs/data-access/calibration-run.models';
import { CalibrationRunsService } from '../../../13-golden-set-runs/data-access/calibration-runs.service';
import { RubricTemplatesService } from '../../../21-rubric-templates/data-access/rubric-templates.service';
import {
  candidateLabel,
  INSTITUTIONAL_CALIBRATION_PATH,
  profilePairOf,
  versionLabel,
} from '../../data-access/institutional-calibration-view';

const VIEW_KEY = 'tpi.view.adminCalibration.hub';

function savedView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

/** One of the four ways in, as a card or a row. */
interface HubOption {
  id: 'manual' | 'ai' | 'external' | 'launch';
  icon: GenericIconName;
  /** Why it cannot be used now, as an i18n key; empty when it can. */
  unavailable: string;
}

/**
 * Backoffice → IA → Calibración: the teacher's hub for the platform. The rubric is the
 * institutional template, the test cases the institutional golden set and "Lanzar calibración"
 * calibrates the evaluator model. The three ways to build it open the teacher's creation flow over
 * the platform authoring of llm-service (P8, `/admin/rubric-authoring/*`).
 */
@Component({
  selector: 'app-institutional-calibration-hub-page',
  imports: [
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericSkeleton,
    GenericViewToggle,
    AuthoringStartModalComponent,
    HelpHintComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './institutional-calibration-hub-page.component.html',
  // The teacher's hub styles, so both screens look the same.
  styleUrls: [
    '../../../../../course-calibration/pages/calibration-hub-page/calibration-hub-page.component.css',
    './institutional-calibration-hub-page.component.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstitutionalCalibrationHubPageComponent {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);

  /** The template and the test cases live in their own screens, under this tab. */
  protected readonly canManageTemplates = computed(() =>
    this.permissions.can('viewAiRubricTemplates'),
  );
  protected readonly canReadGoldenSet = computed(() =>
    this.permissions.can('viewInstitutionalGoldenSet'),
  );

  protected readonly help = CALIBRATION_HELP;
  protected readonly templatesPath = `${INSTITUTIONAL_CALIBRATION_PATH}/rubric-templates`;
  protected readonly casesPath = `${INSTITUTIONAL_CALIBRATION_PATH}/cases`;
  private readonly profile = inject(CalibrationProfileService).profileResource();
  private readonly templates = inject(RubricTemplatesService).templatesResource();
  private readonly goldenSets = inject(InstitutionalGoldenSetsService).goldenSetsResource();
  private readonly evaluator = inject(CalibrationRunsService).activeEvaluatorResource();

  // An httpResource throws on `value()` after a failure: every read asks `hasValue()` first.
  private readonly pair = computed(() =>
    profilePairOf(this.profile.hasValue() ? this.profile.value() : null),
  );
  private readonly activeEvaluator = computed(() =>
    toEvaluatorCandidate(this.evaluator.hasValue() ? this.evaluator.value() : null),
  );

  /** Active once the profile is set and a calibrated evaluator grades the platform. */
  readonly state = computed<'loading' | 'active' | 'inactive' | 'unknown'>(() => {
    const error = this.profile.error();
    if (error) return isMissingProfile(error) ? 'inactive' : 'unknown';
    if (!this.profile.hasValue() && this.profile.isLoading()) return 'loading';
    if (!this.pair()) return 'inactive';
    return this.activeEvaluator() ? 'active' : 'inactive';
  });

  /** "Plantilla institucional · v2 · Casos base · v1", once the versions are known. */
  readonly currentName = computed(() => {
    const pair = this.pair();
    if (!pair) return '';
    const rubric = versionLabel(this.templates.value()?.items.find(i => i.id === pair.rubricId));
    const cases = versionLabel(this.goldenSets.value()?.items.find(i => i.id === pair.goldenSetId));
    return [rubric, cases].filter(part => !!part).join(' · ');
  });

  readonly evaluatorName = computed(() => {
    const candidate = this.activeEvaluator();
    return candidate ? candidateLabel(candidate) : '';
  });

  readonly view = signal<ViewMode>(savedView());
  readonly options = computed<HubOption[]>(() => {
    // Building writes the institutional template: a read-only admin sees the cards and why not.
    const author = this.permissions.can('authorInstitutionalRubric')
      ? ''
      : 'admin.institutionalCalibration.needsWrite';
    // Launching saves the profile and the model of the whole platform: it needs its own capability.
    const launch = this.permissions.can('startInstitutionalCalibration')
      ? ''
      : 'admin.institutionalCalibration.needsLaunch';
    return [
      { id: 'manual', icon: 'edit', unavailable: author },
      { id: 'ai', icon: 'bot', unavailable: author },
      { id: 'external', icon: 'link', unavailable: author },
      { id: 'launch', icon: 'play', unavailable: launch },
    ];
  });

  /** The published institutional templates, to start from one of them. */
  readonly publishedRubrics = computed<ExistingRubricOption[]>(() =>
    (this.templates.value()?.items ?? [])
      .filter(item => item.state === 'PUBLISHED')
      .map(item => ({
        id: item.id,
        name: item.name,
        version: item.version,
        active: item.id === this.pair()?.rubricId,
      })),
  );
  readonly startMode = signal<AuthoringMode>('ai');
  readonly startOpen = signal(false);

  setView(mode: ViewMode): void {
    this.view.set(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // The view is a preference: without storage it simply is not remembered.
    }
  }

  /** @param option the card the admin picked */
  choose(option: HubOption): void {
    if (option.unavailable) return;
    if (option.id === 'launch') {
      void this.router.navigate([INSTITUTIONAL_CALIBRATION_PATH, 'launch']);
      return;
    }
    this.startMode.set(option.id);
    this.startOpen.set(true);
  }

  /** The starting point was chosen: the creation flow opens on the criteria. */
  start(choice: { source: StartSource; baseId: string | null }): void {
    void this.router.navigate([INSTITUTIONAL_CALIBRATION_PATH, 'create'], {
      queryParams: { mode: this.startMode(), from: choice.baseId ?? undefined },
    });
  }
}
