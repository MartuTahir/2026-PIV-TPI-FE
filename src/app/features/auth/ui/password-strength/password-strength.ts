import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const LEVELS = ['Muy débil', 'Débil', 'Media', 'Fuerte', 'Muy fuerte'] as const;

/** Visual meter for the password policy checked by PASSWORD_VALIDATORS in the registration forms. */
@Component({
  selector: 'app-password-strength',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './password-strength.html',
  styleUrl: './password-strength.css',
})
export class PasswordStrength {
  readonly password = input('');

  protected readonly score = computed(() => {
    const value = this.password();
    let score = 0;
    if (value.length >= 12) score++;
    if (/[a-z]/.test(value)) score++;
    if (/[A-Z]/.test(value)) score++;
    if (/\d/.test(value)) score++;
    return score;
  });

  protected readonly label = computed(() => LEVELS[this.score()]);
}
