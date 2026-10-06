import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import { EvidenceFlag } from '../../evidence-panel.models';

/** Human text per known flag code (CON-501). */
const FLAG_LABELS: Readonly<Record<string, string>> = {
  CHAIN_BREAK: 'La cadena de eventos no cierra entre dos hechos presentes.',
  UNEXPLAINED_GAP: 'Hay un tramo de la historia sin explicación registrada.',
  PUSH_WITHOUT_TELEMETRY: 'Hubo un push aceptado sin actividad registrada antes.',
  PASTE_BURST_VS_AI: 'Un pegado grande siguió de cerca a una respuesta de la IA.',
  CLOCK_SKEW: 'El reloj del equipo del alumno difiere del reloj del servidor.',
  UNEXPLAINED_DIFF_LINES: 'El push trae líneas que no explican los eventos de edición.',
  IMAGE_DIGEST_MISMATCH: 'Una imagen reportada no está en la configuración del desafío.',
  DEVICE_CHANGED: 'El intento siguió en otro equipo (cambió la instalación).',
  EGRESS_BLOCKED: 'Se bloquearon intentos de conexión a un host no permitido.',
};

/**
 * Presents the flags of an attempt (DSH-005). It states once that flags prompt
 * review and are not findings, and it never shows a score or a verdict (TML-020).
 */
@Component({
  selector: 'app-evidence-flags-panel',
  imports: [GenericButton, GenericEmptyState],
  template: `
    <section class="flags" aria-label="Señales para revisar">
      <p class="flags__notice" role="note">
        Estas señales señalan puntos para revisar. No son hallazgos ni determinan una sanción.
      </p>
      @if (flags().length === 0) {
        <generic-empty-state
          title="Sin señales"
          description="Este intento no tiene señales para revisar."
        />
      } @else {
        <ul class="flags__list">
          @for (flag of flags(); track flag.code + flag.severity) {
            <li class="flags__item">
              <generic-button
                variant="ghost"
                size="sm"
                [attr.aria-label]="'Ver evidencia de ' + label(flag.code)"
                (click)="onFlagClick(flag)"
              >
                <span class="flags__code">{{ flag.code }}</span>
                <span class="flags__text">{{ label(flag.code) }}</span>
                <span class="flags__severity">{{ flag.severity }}</span>
              </generic-button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .flags__notice {
      margin: 0 0 0.5rem;
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.8125rem;
    }
    .flags__list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .flags__item {
      display: flex;
    }
    .flags__code {
      font-family: var(--tpi-font-mono, monospace);
      font-weight: 600;
    }
    .flags__severity {
      margin-left: auto;
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceFlagsPanelComponent {
  /** The flags to present. */
  readonly flags = input.required<readonly EvidenceFlag[]>();

  /** Emitted when the user clicks a flag, so the container can scroll to the evidence. */
  readonly flagClicked = output<EvidenceFlag>();

  /**
   * The human text of a flag code, or the code verbatim when it is unknown
   * (CON-501).
   * @param code the flag code
   * @returns the text to show
   */
  label(code: string): string {
    return FLAG_LABELS[code] ?? code;
  }

  /**
   * Emits the clicked flag.
   * @param flag the flag that was clicked
   */
  onFlagClick(flag: EvidenceFlag): void {
    this.flagClicked.emit(flag);
  }
}
