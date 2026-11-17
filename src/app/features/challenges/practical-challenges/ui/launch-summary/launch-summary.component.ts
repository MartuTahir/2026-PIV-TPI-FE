import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { IntroFact } from '../../../../courses/data-access/challenge-intro-facts';

/**
 * Summary column of the launch wizard: the deadline, the state of the app and of the repository,
 * the rules of the attempt and the buttons that walk the levels. It owns no state; the wizard
 * decides every value and what each button does. The page can project two pieces through the
 * wizard: `[wizardOpening]`, the waiting message while the attempt opens, and `[launchStatus]`, the
 * state of the app.
 */
@Component({
  selector: 'app-launch-summary',
  imports: [GenericBadge, GenericButton, GenericIcon, TPipe],
  template: `
    <aside class="side" aria-labelledby="wizard-summary-title">
      <div class="side-head">
        <h2 id="wizard-summary-title" class="eyebrow">
          {{ 'attemptLaunch.wizard.summary' | t }}
        </h2>
        @if (deadlineLeft(); as left) {
          <div class="dl-mini" [attr.title]="'attemptLaunch.wizard.deadlineHint' | t">
            <span class="dl-row">
              <generic-icon name="clock" [size]="14" />
              <b data-testid="deadline">{{ left }}</b>
            </span>
            @if (deadlineClose(); as close) {
              <small data-testid="deadline-close">
                {{ 'attemptLaunch.wizard.closes' | t: { date: close } }}
              </small>
            }
          </div>
        }
      </div>
      @if (opening()) {
        <!-- Waiting messages go in the summary: the stages never give way to a loading screen. -->
        <div class="side-wait" role="status" data-testid="wizard-waiting">
          <ng-content select="[wizardOpening]" />
        </div>
      }
      <dl class="facts">
        @if (showApp()) {
          <div>
            <dt>{{ 'attemptLaunch.wizard.app' | t }}</dt>
            <dd><ng-content select="[launchStatus]" /></dd>
          </div>
        }
        @if (repoReady() || creating()) {
          <div>
            <dt>{{ 'attemptLaunch.wizard.repo' | t }}</dt>
            <dd>
              <generic-badge [tone]="repoReady() ? 'success' : 'gold'" data-testid="repo-chip">
                {{
                  (repoReady()
                    ? 'attemptLaunch.wizard.repoState.ready'
                    : 'attemptLaunch.wizard.repoState.creating'
                  ) | t
                }}
              </generic-badge>
            </dd>
          </div>
        }
      </dl>
      @if (phrase(); as text) {
        <p
          class="repo-phrase"
          [class.slow]="phraseSlow()"
          [class.done]="repoReady()"
          role="status"
          aria-live="polite"
          data-testid="forge-phrase"
        >
          {{ text }}
        </p>
      }
      <hr class="sep" />
      <div class="side-scroll" tabindex="0" [attr.aria-label]="'attemptLaunch.wizard.details' | t">
        <dl class="facts">
          @if (language(); as value) {
            <div data-fact="language">
              <dt>{{ 'attemptLaunch.wizard.language' | t }}</dt>
              <dd>
                <generic-badge appearance="outline">{{ value }}</generic-badge>
              </dd>
            </div>
          }
          @if (modality(); as value) {
            <div data-fact="modality">
              <dt>{{ 'attemptLaunch.wizard.modality' | t }}</dt>
              <dd>{{ value }}</dd>
            </div>
          }
          @for (fact of facts(); track fact.key) {
            <div [attr.data-fact]="fact.key">
              <dt>{{ fact.label }}</dt>
              <dd>{{ fact.value }}</dd>
            </div>
          }
        </dl>
        @if (helpers().length > 0) {
          <ul class="helpers">
            @for (helper of helpers(); track helper) {
              <li>{{ helper }}</li>
            }
          </ul>
        }
      </div>
      <div class="side-foot" [class.opening]="opening()">
        <div class="wz-nav">
          <generic-button
            variant="ghost"
            [disabled]="isFirst()"
            (click)="back.emit()"
            data-testid="wizard-back"
          >
            <generic-icon name="arrow-left" [size]="16" />
            {{ 'attemptLaunch.wizard.back' | t }}
          </generic-button>
          <generic-button
            variant="primary"
            [disabled]="isLast()"
            (click)="next.emit()"
            data-testid="wizard-next"
          >
            {{ (isFirst() ? 'attemptLaunch.wizard.start' : 'attemptLaunch.wizard.next') | t }}
            <generic-icon name="arrow-right" [size]="16" />
          </generic-button>
        </div>
        <generic-button
          class="skip"
          variant="link"
          size="sm"
          [disabled]="isLast()"
          (click)="skip.emit()"
          data-testid="wizard-skip"
        >
          {{ 'attemptLaunch.wizard.skip' | t }}
        </generic-button>
      </div>
    </aside>
  `,
  styleUrl: './launch-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchSummaryComponent {
  /** Time left until the deadline ("6 días 23 h"), or null without one. */
  readonly deadlineLeft = input<string | null>(null);
  /** When the deadline falls ("04/11, 20:46"), or null without one. */
  readonly deadlineClose = input<string | null>(null);
  /** The attempt opens on another screen: the waiting message shows and the levels can't be walked. */
  readonly opening = input(false);
  /** The attempt exists, so the state of its app is shown. */
  readonly showApp = input(false);
  /** The repository of the attempt is being created. */
  readonly creating = input(false);
  /** The repository of the attempt is ready. */
  readonly repoReady = input(false);
  /** Phrase about the repository while it is created, or null when there is none to show. */
  readonly phrase = input<string | null>(null);
  /** The repository is taking longer than usual. */
  readonly phraseSlow = input(false);
  /** Language of the challenge, or null. */
  readonly language = input<string | null>(null);
  /** Modality of the challenge, or null. */
  readonly modality = input<string | null>(null);
  /** The rules of the attempt the introduction showed. */
  readonly facts = input<readonly IntroFact[]>([]);
  /** What the attempt allows besides the code, in words. */
  readonly helpers = input<readonly string[]>([]);
  /** The wizard is on the statement, so there is nothing to go back to. */
  readonly isFirst = input(false);
  /** The wizard is on the last level, so there is nothing ahead. */
  readonly isLast = input(false);

  /** The student goes back one stage. */
  readonly back = output<void>();
  /** The student goes ahead one stage. */
  readonly next = output<void>();
  /** The student skips to the last level. */
  readonly skip = output<void>();
}
