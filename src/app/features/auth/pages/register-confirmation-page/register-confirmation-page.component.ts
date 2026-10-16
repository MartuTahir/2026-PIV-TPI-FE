import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { GenericButton } from '@2026-p4-fe/ui';
import { AuthShell } from '../../ui/auth-shell/auth-shell';

@Component({
  selector: 'app-register-confirmation-page',
  standalone: true,
  imports: [AuthShell, GenericButton, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-shell title="Revisá tu email" subtitle="Estás a un paso de activar tu cuenta">
      <div class="notice">
        <div class="notice-icon">📬</div>
        <p>
          Te enviamos un enlace de activación
          @if (email) {
            a
            <strong>{{ email }}</strong>
          } @else {
            a tu casilla de correo
          }
          . Abrilo y presioná el botón de activar para poder iniciar sesión.
        </p>
        <p class="hint">
          Si tu cliente de correo institucional escanea los enlaces automáticamente, no te
          preocupes: la activación solo ocurre cuando vos apretás el botón, no al abrir el link.
        </p>
      </div>

      <generic-button variant="ghost" class="submit" (click)="goLogin()">
        Ir a iniciar sesión
      </generic-button>
      <p class="footer-line">
        ¿No te llegó nada?
        <a routerLink="/resend-activation">Reenviar enlace</a>
      </p>
    </app-auth-shell>
  `,
  styleUrl: './register-confirmation-page.component.css',
})
export class RegisterConfirmationPageComponent {
  private readonly router = inject(Router);
  protected readonly email = (history.state as { email?: string } | null)?.email ?? '';

  goLogin(): void {
    void this.router.navigateByUrl('/login');
  }
}
