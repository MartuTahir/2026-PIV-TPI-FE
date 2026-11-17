import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCodeBlock,
  GenericSegmented,
  GenericSkeleton,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { errorStatus } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PracticalEnvironmentService } from '../../../challenges/practical-challenges/data-access/practical-environment.service';
import { detectLaunchOs } from '../../../challenges/practical-challenges/ui/launch-short-command/launch-short-command.component';

/** Systems the "open without code" command exists for. macOS has no such command yet. */
type SetupOs = 'windows' | 'linux';

const SETUP_OS_IDS: readonly SetupOs[] = ['windows', 'linux'];

/** One line of the requirements list. */
interface RequirementRow {
  readonly label: string;
  readonly value: string;
}

/**
 * "Preparar mi equipo": the student downloads at home, with a good connection, what the practical
 * challenges need, so the university network is not in the way later. The work happens in the
 * desktop app (it shows the real size before starting); this page only explains it and gives the
 * one-line command that opens the app without a pairing code. The page cannot know whether the
 * student finished, because the backend keeps no such signal: both buttons just go on.
 */
@Component({
  selector: 'app-desktop-setup-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericSegmented,
    GenericSkeleton,
    GenericText,
    GenericTitle,
    TPipe,
  ],
  template: `
    <section class="page" data-testid="desktop-setup">
      <header class="head">
        <generic-title [level]="1">{{ 'desktopSetup.title' | t }}</generic-title>
        <generic-text>{{ 'desktopSetup.lead' | t }}</generic-text>
      </header>

      <generic-card>
        <section class="panel" aria-labelledby="desktop-setup-what-title">
          <h2 id="desktop-setup-what-title">{{ 'desktopSetup.what.title' | t }}</h2>
          <p>{{ 'desktopSetup.what.body' | t }}</p>
          <ul>
            <li>{{ 'desktopSetup.what.stepOpen' | t }}</li>
            <li>{{ 'desktopSetup.what.stepReview' | t }}</li>
            <li>{{ 'desktopSetup.what.stepHello' | t }}</li>
          </ul>
          <p data-testid="desktop-setup-size">{{ 'desktopSetup.what.size' | t }}</p>
        </section>
      </generic-card>

      @if (loading()) {
        <generic-skeleton variant="card" [lines]="6" />
      } @else if (failed()) {
        <generic-callout
          tone="danger"
          [title]="'desktopSetup.error.title' | t"
          data-testid="desktop-setup-error"
        >
          <p>{{ 'desktopSetup.error.body' | t }}</p>
          <generic-button action variant="secondary" size="sm" (click)="service.reload()">
            {{ 'common.actions.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (!hasOpenCommands()) {
        <generic-callout
          tone="info"
          [title]="'desktopSetup.unavailable.title' | t"
          data-testid="desktop-setup-unavailable"
        >
          <p>{{ 'desktopSetup.unavailable.body' | t }}</p>
        </generic-callout>
      } @else {
        @if (requirementRows().length > 0) {
          <generic-card>
            <section class="panel" aria-labelledby="desktop-setup-requirements-title">
              <h2 id="desktop-setup-requirements-title">
                {{ 'practicalEnvironment.requirements.title' | t }}
              </h2>
              <dl class="requirements" data-testid="desktop-setup-requirements">
                @for (row of requirementRows(); track row.label) {
                  <div class="requirement">
                    <dt>{{ row.label }}</dt>
                    <dd>{{ row.value }}</dd>
                  </div>
                }
              </dl>
              <p class="small">
                {{ 'practicalEnvironment.requirements.docker' | t: dockerParams() }}
              </p>
            </section>
          </generic-card>
        }

        <generic-card>
          <section class="panel" aria-labelledby="desktop-setup-command-title">
            <h2 id="desktop-setup-command-title">{{ 'desktopSetup.command.title' | t }}</h2>
            <p>{{ 'desktopSetup.command.lead' | t }}</p>
            <generic-segmented
              [options]="osOptions()"
              [value]="os()"
              (valueChange)="onOs($event)"
              [label]="'desktopSetup.command.osLabel' | t"
            />
            @if (command(); as current) {
              <generic-code-block
                [code]="current"
                [filename]="os() === 'windows' ? 'PowerShell' : 'Terminal'"
                [showCopyButton]="true"
                [copyFailedLabel]="'practicalEnvironment.copyFailed' | t"
                data-testid="desktop-setup-command"
              />
            } @else {
              <p class="small" data-testid="desktop-setup-no-command">
                {{ 'desktopSetup.command.missingForOs' | t }}
              </p>
            }
          </section>
        </generic-card>

        <generic-callout tone="info" density="compact" data-testid="desktop-setup-update-note">
          <p>{{ 'desktopSetup.updateNote' | t }}</p>
        </generic-callout>
      }

      <footer class="actions">
        <generic-button
          variant="secondary"
          size="md"
          (click)="goOn()"
          data-testid="desktop-setup-skip"
        >
          {{ 'desktopSetup.actions.skip' | t }}
        </generic-button>
        <generic-button
          variant="primary"
          size="md"
          (click)="goOn()"
          data-testid="desktop-setup-done"
        >
          {{ 'desktopSetup.actions.done' | t }}
        </generic-button>
      </footer>
    </section>
  `,
  styles: `
    .page {
      display: grid;
      gap: var(--page-gap);
      max-width: 48rem;
    }

    .head {
      display: grid;
      gap: var(--space-2);
    }

    .panel {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }

    .panel h2,
    .panel p,
    .panel ul {
      margin: 0;
    }

    .panel ul {
      padding-left: 1.25rem;
    }

    .panel generic-code-block {
      display: block;
      min-width: 0;
      max-width: 100%;
    }

    .small {
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }

    .requirements {
      display: grid;
      gap: var(--space-2);
      margin: 0;
    }

    .requirement {
      display: flex;
      gap: var(--space-2);
      justify-content: space-between;
    }

    .requirement dt {
      color: var(--tpi-text-secondary);
    }

    .requirement dd {
      margin: 0;
      text-align: right;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      justify-content: flex-end;
    }

    /* On a phone the floating help button sits over the last button, so leave it room. */
    @media (max-width: 40rem) {
      .actions {
        padding-inline-end: 4.5rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesktopSetupPageComponent {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);
  protected readonly service = inject(PracticalEnvironmentService);

  private readonly picked = signal<SetupOs | null>(null);
  private readonly detected = detectLaunchOs(this.document.defaultView?.navigator);

  private readonly environment = computed(() => this.service.environment.value() ?? null);
  private readonly openCommands = computed(() => this.environment()?.openCommands ?? null);

  /** The backend did not answer yet. */
  protected readonly loading = computed(
    () => !this.service.environment.hasValue() && !this.service.environment.error(),
  );
  /** A 404 is an older backend without the endpoint: it reads as "not available yet". */
  protected readonly failed = computed(() => {
    const error = this.service.environment.error();
    return !!error && errorStatus(error) !== 404;
  });
  /** Whether the backend offers the open commands at all (an older one does not). */
  protected readonly hasOpenCommands = computed(() => {
    const commands = this.openCommands();
    return !!commands && (!!commands.windows || !!commands.linux);
  });

  /** System shown: the pick, or the guess from the browser moved to a system that has a command. */
  protected readonly os = computed((): SetupOs => {
    const picked = this.picked();
    if (picked) return picked;
    const commands = this.openCommands();
    const guess: SetupOs = this.detected === 'linux' ? 'linux' : 'windows';
    if (commands && !commands[guess]) return guess === 'windows' ? 'linux' : 'windows';
    return guess;
  });
  /** The pairing command is never a fallback: only `open_commands` feeds this. */
  protected readonly command = computed(() => this.openCommands()?.[this.os()] ?? '');

  protected readonly osOptions = computed(() => {
    this.i18n.lang();
    return SETUP_OS_IDS.map(id => ({
      value: id,
      label: this.i18n.t(`practicalEnvironment.tabs.${id}`),
    }));
  });

  protected readonly requirementRows = computed<readonly RequirementRow[]>(() => {
    this.i18n.lang();
    const requirements = this.environment()?.requirements;
    if (!requirements) return [];
    const { minimum, recommended } = requirements;
    const range = (min: number, rec: number, unit = ''): string => {
      const format = (value: number): string => (unit ? `${value} ${unit}` : `${value}`);
      return this.i18n.t('practicalEnvironment.requirements.range', {
        min: format(min),
        rec: format(rec),
      });
    };
    return [
      {
        label: this.i18n.t('practicalEnvironment.requirements.ram'),
        value: range(minimum.ramGb, recommended.ramGb, 'GB'),
      },
      {
        label: this.i18n.t('practicalEnvironment.requirements.disk'),
        value: range(minimum.diskGb, recommended.diskGb, 'GB'),
      },
      {
        label: this.i18n.t('practicalEnvironment.requirements.cpu'),
        value: range(minimum.cpuCores, recommended.cpuCores),
      },
    ];
  });

  protected readonly dockerParams = computed(() => ({
    version: this.environment()?.requirements?.dockerVersion ?? '',
  }));

  protected onOs(value: string): void {
    const picked = SETUP_OS_IDS.find(id => id === value);
    if (picked) this.picked.set(picked);
  }

  /** Both "Omitir" and "Ya terminé" continue: nothing records whether the setup was done. */
  protected goOn(): void {
    void this.router.navigateByUrl('/dashboard');
  }
}
