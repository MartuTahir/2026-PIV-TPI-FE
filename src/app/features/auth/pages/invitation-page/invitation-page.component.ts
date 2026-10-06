import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import { invitationErrorMessage } from '../../data-access/invitation-errors';
import {
  InvitationKind,
  InvitationNextStep,
  invitationRouteForNextStep,
} from '../../data-access/invitation.models';
import { InvitationService } from '../../data-access/invitation.service';
import { consumeInvitationToken } from '../../data-access/invitation-token';
import { AuthShell } from '../../ui/auth-shell/auth-shell';

type Status = 'idle' | 'loading' | 'ready' | 'error';

/** Body copy shown once `peek` classified the account behind the email. */
const KIND_COPY: Readonly<Record<InvitationKind, string>> = {
  NEW: 'Todavía no tenés cuenta en la plataforma. Completá tus datos y subí una foto para crearla y matricularte.',
  EXISTING:
    'Ya tenés una cuenta en la plataforma. Ingresá con el código de la cohorte y quedás matriculado.',
  RESUME: 'Tu registro quedó a medias. Retomalo donde lo dejaste para matricularte.',
};

/** Call to action that starts each next step. */
const NEXT_STEP_LABELS: Readonly<Record<InvitationNextStep, string>> = {
  REGISTER: 'Crear mi cuenta',
  OTP: 'Verificar mi email',
  REDEEM: 'Ingresar a la cohorte',
};

/**
 * Acceptance screen of the public invitation flow.
 *
 * The token is read from the URL fragment and wiped immediately. `peek` never
 * consumes the token, but it is still triggered by an explicit click — the
 * same deliberate pattern as the activation page — so mail scanners that
 * pre-visit links cannot spend the flow's rate budget.
 */
@Component({
  selector: 'app-invitation-page',
  standalone: true,
  imports: [AuthShell, GenericButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invitation-page.component.html',
  styleUrl: './invitation-page.component.css',
})
export class InvitationPageComponent {
  private readonly flow = inject(InvitationFlowState);
  private readonly invitationService = inject(InvitationService);
  private readonly router = inject(Router);

  protected readonly status = signal<Status>('idle');
  protected readonly errorMessage = signal<string | null>(null);

  /** Last `peek` answer; going back to this step reuses it instead of re-asking. */
  protected readonly peek = this.flow.peek;

  protected readonly kindCopy = computed(() => {
    const kind = this.peek()?.kind;
    return kind ? KIND_COPY[kind] : '';
  });

  protected readonly continueLabel = computed(() => {
    const nextStep = this.peek()?.nextStep;
    return nextStep ? NEXT_STEP_LABELS[nextStep] : '';
  });

  protected readonly courseName = computed(() => this.peek()?.courseName ?? '');

  constructor() {
    const fromFragment = consumeInvitationToken();
    if (fromFragment) {
      this.flow.setToken(fromFragment);
    }
    if (!this.flow.token()) {
      this.status.set('error');
      this.errorMessage.set('El enlace no tiene un token de invitación válido.');
      return;
    }
    if (this.flow.peek()) {
      this.status.set('ready');
    }
  }

  /** Explicit acceptance: reads the invitation without consuming it. */
  accept(): void {
    const token = this.flow.token();
    if (!token || this.status() === 'loading') return;

    this.errorMessage.set(null);
    this.status.set('loading');
    this.invitationService.peek(token).subscribe({
      next: peek => {
        this.flow.setPeek(peek);
        this.status.set('ready');
      },
      error: (error: unknown) => {
        this.status.set('error');
        this.errorMessage.set(
          invitationErrorMessage(
            error,
            'No pudimos leer la invitación. Probá de nuevo en unos minutos.',
          ),
        );
      },
    });
  }

  /** Moves to the screen the account needs: registration, OTP or cohort code. */
  continueToNextStep(): void {
    const nextStep = this.peek()?.nextStep;
    if (!nextStep) return;
    void this.router.navigateByUrl(invitationRouteForNextStep(nextStep));
  }

  goLogin(): void {
    void this.router.navigateByUrl('/login');
  }
}
