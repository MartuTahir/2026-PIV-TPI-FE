import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericProgress } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { findPredictablePattern } from './password-predictability';

const LEVEL_KEYS = ['veryWeak', 'weak', 'fair', 'strong', 'veryStrong'] as const;
/** A predictable password never reads above "weak", whatever character classes it mixes. */
const PREDICTABLE_MAX_SCORE = 1;
const LEVEL_TONES = ['danger', 'danger', 'gold', 'primary', 'success'] as const;

/**
 * Visual meter for the password policy checked by PASSWORD_VALIDATORS in the registration forms.
 * It also warns about easy-to-guess passwords, but never blocks them: the user may keep theirs.
 */
@Component({
  selector: 'app-password-strength',
  standalone: true,
  imports: [GenericProgress, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './password-strength.html',
  styleUrl: './password-strength.css',
})
export class PasswordStrength {
  readonly password = input('');

  protected readonly predictableReason = computed(() => findPredictablePattern(this.password()));

  protected readonly score = computed(() => {
    const value = this.password();
    let score = 0;
    if (value.length >= 12) score++;
    if (/[a-z]/.test(value)) score++;
    if (/[A-Z]/.test(value)) score++;
    if (/\d/.test(value)) score++;
    return this.predictableReason() ? Math.min(score, PREDICTABLE_MAX_SCORE) : score;
  });

  protected readonly tone = computed(() => LEVEL_TONES[this.score()]);

  protected readonly levelKey = computed(() => `auth.passwordStrength.${LEVEL_KEYS[this.score()]}`);
}
