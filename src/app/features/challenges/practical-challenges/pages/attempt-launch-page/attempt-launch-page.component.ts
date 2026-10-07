import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericCountdownTimer,
  GenericStepper,
} from '@2026-p4-fe/ui';

import { AssessmentSessionStatus, PairingCode } from '../../data-access/assessment-pairing.models';
import {
  PairingFailureView,
  describePairingFailure,
  describeSessionStatus,
} from '../../data-access/assessment-pairing-messages';
import { AssessmentPairingService } from '../../data-access/assessment-pairing.service';
import { DesktopAppLauncher } from '../../data-access/desktop-app-launcher.service';
import { ViewportService } from '../../data-access/viewport.service';
import { DesktopOnlyNoticeComponent } from '../../ui/desktop-only-notice/desktop-only-notice.component';

/** How often the desktop session status is read while the page is open (SWF-005). */
export const SESSION_STATUS_POLL_MS = 10_000;

/** Steps the student follows when the link does not open the app (SWF-003). */
export const MANUAL_PAIRING_STEPS = [
  { id: 'install', label: 'Instalá la app de evaluación y abrila' },
  { id: 'checks', label: 'Esperá a que termine la verificación de requisitos' },
  { id: 'code', label: 'Escribí el código en "Type the pairing code"' },
  { id: 'consent', label: 'Leé y aceptá el consentimiento' },
];

/**
 * Seconds from now until an instant, never negative.
 * @param instant ISO-8601 instant
 * @param nowMs current time in milliseconds
 * @returns whole seconds left
 */
export function secondsUntil(instant: string, nowMs: number): number {
  const target = Date.parse(instant);
  return Number.isNaN(target) ? 0 : Math.max(0, Math.floor((target - nowMs) / 1000));
}

/**
 * Launch page of a practical attempt (G05-HU-57, SWF-003 to SWF-008). Coding is done in the
 * desktop assessment app: this page requests a one-time pairing code, opens the app with its
 * link and shows the code for manual entry, the requirements, what is recorded and the status of
 * the desktop session. It never edits nor submits code.
 */
@Component({
  selector: 'app-attempt-launch-page',
  imports: [
    DatePipe,
    DesktopOnlyNoticeComponent,
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericCountdownTimer,
    GenericStepper,
  ],
  template: `
    <section class="launch">
      <h1 class="launch__title">Resolver el desafío práctico</h1>

      @if (!isDesktop()) {
        <app-desktop-only-notice />
      } @else if (!validAttempt()) {
        <generic-callout tone="red" title="No se pudo abrir el intento">
          <p>Volvé al desafío y abrilo de nuevo.</p>
        </generic-callout>
      } @else {
        <p class="launch__lead">
          Los desafíos prácticos se resuelven en la app de evaluación, en tu computadora. Desde acá
          la abrís, ves el estado de tu sesión y el plazo.
        </p>

        <div class="launch__status" role="status" aria-live="polite">
          <generic-callout [tone]="statusView().tone" title="Estado de la app">
            <p>{{ statusView().label }}</p>
            @if (status()?.lastSignalAt; as lastSignal) {
              <p class="launch__meta">Última señal recibida: {{ lastSignal | date: 'HH:mm:ss' }}</p>
            }
            @if (deadlineList().length > 0) {
              <p class="launch__meta">
                Plazo: {{ status()?.deadline | date: 'dd/MM HH:mm' }} — quedan
                @for (deadline of deadlineList(); track deadline) {
                  <generic-countdown-timer [durationSeconds]="secondsLeft(deadline)" />
                }
              </p>
            }
          </generic-callout>
        </div>

        @if (failure(); as fail) {
          <generic-callout tone="red" title="No se pudo pedir el código">
            <p>{{ fail.message }}</p>
          </generic-callout>
        }

        <div class="launch__actions">
          <generic-button
            variant="cyan"
            [disabled]="!canRequest()"
            (click)="openInApp()"
            data-testid="open-in-app"
          >
            Abrir en la app de evaluación
          </generic-button>
          @if (code()) {
            <generic-button
              variant="ghost"
              [disabled]="!canRequest()"
              (click)="requestCode(false)"
              data-testid="new-code"
            >
              Pedir otro código
            </generic-button>
          }
        </div>
        <p class="launch__meta">Para entregar, usá el botón "Entregar" de la app de evaluación.</p>

        @if (code(); as current) {
          <section class="launch__code" aria-labelledby="launch-code-title">
            <h2 id="launch-code-title">¿No se abrió la app?</h2>
            @if (codeExpired()) {
              <generic-callout tone="gold" title="El código venció">
                <p>Pedí otro código para vincular la app.</p>
              </generic-callout>
            } @else {
              <p>
                Escribí este código en la app. Vale una sola vez y vence en
                @for (item of codeList(); track item.code) {
                  <generic-countdown-timer
                    [durationSeconds]="secondsLeft(item.expiresAt)"
                    (expired)="codeExpired.set(true)"
                  />
                }
              </p>
              <generic-code-block [code]="current.code" language="text" [showCopyButton]="true" />
            }
            <generic-stepper [steps]="manualSteps" orientation="vertical" />
          </section>
        }

        <section class="launch__info" aria-labelledby="launch-requirements-title">
          <h2 id="launch-requirements-title">Requisitos de tu computadora</h2>
          <ul>
            <li>Windows 10 u 11 con WSL2, macOS o Linux.</li>
            <li>Docker instalado y en ejecución.</li>
            <li>Al menos 8 GB de memoria y 15 GB libres en disco.</li>
          </ul>
          <p>Contar con un equipo adecuado es responsabilidad de cada estudiante.</p>
        </section>

        <section class="launch__info" aria-labelledby="launch-record-title">
          <h2 id="launch-record-title">Qué se registra mientras resolvés</h2>
          <p>
            La app registra la actividad dentro del entorno de evaluación: archivos, terminal,
            versiones de Git y conversaciones con el tutor de IA. No registra el resto de tu
            computadora. Los registros se conservan cinco años y los ven tus docentes del curso. La
            app te muestra el texto completo y te pide aceptarlo antes de empezar.
          </p>
        </section>
      }
    </section>
  `,
  styles: [
    `
      .launch {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        max-width: 48rem;
        margin: 0 auto;
        padding: 1.5rem 1rem;
      }

      .launch__title {
        margin: 0;
      }

      .launch__lead,
      .launch__meta {
        margin: 0;
      }

      .launch__meta {
        font-size: 0.875rem;
        opacity: 0.85;
      }

      .launch__actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
      }

      .launch__code,
      .launch__info {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }

      .launch__code h2,
      .launch__info h2 {
        margin: 0;
        font-size: 1.1rem;
      }

      .launch__info ul {
        margin: 0;
        padding-left: 1.25rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptLaunchPageComponent {
  private readonly pairing = inject(AssessmentPairingService);
  private readonly launcher = inject(DesktopAppLauncher);
  private readonly viewport = inject(ViewportService);

  /** Attempt id, bound from the `attempts/:intentoId` route parameter. */
  readonly intentoId = input<string>();

  readonly manualSteps = MANUAL_PAIRING_STEPS;
  readonly isDesktop = this.viewport.isDesktop;
  readonly code = signal<PairingCode | null>(null);
  readonly codeExpired = signal(false);
  readonly failure = signal<PairingFailureView | null>(null);
  readonly requesting = signal(false);
  readonly status = signal<AssessmentSessionStatus | null>(null);
  /** Until when the backend asked to wait before another code (rate limit). */
  private readonly waitUntilMs = signal(0);

  readonly validAttempt = computed(() => /^[A-Za-z0-9-]{1,64}$/.test(this.intentoId() ?? ''));
  readonly statusView = computed(() => describeSessionStatus(this.status() ?? { session: 'NONE' }));
  /** One entry per code, so the countdown restarts when a new code arrives. */
  readonly codeList = computed(() => {
    const current = this.code();
    return current === null ? [] : [current];
  });
  /** One entry per deadline, so the countdown restarts when the deadline changes. */
  readonly deadlineList = computed(() => {
    const deadline = this.status()?.deadline;
    return deadline === undefined || this.statusView().closed ? [] : [deadline];
  });
  readonly canRequest = computed(
    () =>
      !this.requesting() &&
      !this.statusView().closed &&
      this.failure()?.canRequestCode !== false &&
      Date.now() >= this.waitUntilMs(),
  );

  constructor() {
    // Reads the desktop session status now and every few seconds while the page is open, so the
    // student sees the app connect without reloading (SWF-005). A failed read keeps the last one.
    effect(onCleanup => {
      const intentoId = this.intentoId();
      if (!this.validAttempt() || intentoId === undefined || !this.isDesktop()) {
        return;
      }
      const read = (): void => {
        this.pairing.sessionStatus(intentoId).subscribe({
          next: status => this.status.set(status),
          error: () => undefined,
        });
      };
      read();
      const timer = setInterval(read, SESSION_STATUS_POLL_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  /**
   * Seconds left until an instant, for the countdowns.
   * @param instant ISO-8601 instant
   * @returns whole seconds, never negative
   */
  secondsLeft(instant: string): number {
    return secondsUntil(instant, Date.now());
  }

  /** Requests a fresh code and hands its link to the operating system. */
  openInApp(): void {
    this.requestCode(true);
  }

  /**
   * Requests a new code for the attempt; the previous one stops working.
   * @param launch whether to open the app with the new code right away
   */
  requestCode(launch: boolean): void {
    const intentoId = this.intentoId();
    if (!this.canRequest() || intentoId === undefined) {
      return;
    }
    this.requesting.set(true);
    this.failure.set(null);
    this.pairing.requestCode(intentoId).subscribe({
      next: code => {
        this.requesting.set(false);
        this.code.set(code);
        this.codeExpired.set(false);
        if (launch) {
          this.launcher.launch(code.launchUri);
        }
      },
      error: (error: unknown) => {
        this.requesting.set(false);
        const view = describePairingFailure(error);
        this.failure.set(view);
        if (view.retryAfterSeconds !== undefined) {
          this.waitFor(view.retryAfterSeconds);
        }
      },
    });
  }

  private waitFor(seconds: number): void {
    this.waitUntilMs.set(Date.now() + seconds * 1000);
    setTimeout(() => {
      this.waitUntilMs.set(0);
      this.failure.set(null);
    }, seconds * 1000);
  }
}
