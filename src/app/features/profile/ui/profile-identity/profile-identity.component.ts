import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericAvatar, GenericBadge, GenericCard } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MeResponse } from '../../../../core/models/auth.model';

/** One fact of the identity strip (legajo, member since, ...). */
interface IdentityFact {
  readonly labelKey: string;
  readonly value: string;
}

/**
 * Identity card at the top of the profile: avatar, name, role, email and account state,
 * plus a strip of facts that depends on the role (students show their legajo).
 */
@Component({
  selector: 'app-profile-identity',
  standalone: true,
  imports: [GenericAvatar, GenericBadge, GenericCard, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-card padding="none">
      <section class="identity" aria-labelledby="profile-name">
        <!-- TODO(ui-kit): the mock's avatar is 112px; GenericAvatar stops at xl (72px). -->
        <generic-avatar class="photo" [name]="fullName()" size="xl" />

        <div class="main">
          <div class="head">
            <div class="titles">
              <div class="name-row">
                <h1 id="profile-name">{{ fullName() }}</h1>
                <generic-badge tone="secondary" size="sm">
                  {{ 'navbar.roles.' + me().role | t }}
                </generic-badge>
              </div>
              <p class="email">
                {{ me().email }}
                @if (me().emailVerified) {
                  <span class="verified">
                    <span aria-hidden="true">✓</span>
                    {{ 'profile.identity.verified' | t }}
                  </span>
                } @else {
                  <span class="unverified">{{ 'profile.identity.unverified' | t }}</span>
                }
              </p>
            </div>
            <generic-badge [tone]="isActive() ? 'success' : 'gold'" size="sm">
              @if (isActive()) {
                <span aria-hidden="true">✓</span>
              }
              {{ 'profile.status.' + me().accountStatus | t }}
            </generic-badge>
          </div>

          @if (facts().length) {
            <dl class="facts">
              @for (fact of facts(); track fact.labelKey) {
                <div class="fact">
                  <dt>{{ fact.labelKey | t }}</dt>
                  <dd class="tpi-num">{{ fact.value }}</dd>
                </div>
              }
            </dl>
          }
        </div>
      </section>
    </generic-card>
  `,
  styleUrl: './profile-identity.component.css',
})
export class ProfileIdentityComponent {
  readonly me = input.required<MeResponse>();

  protected readonly fullName = computed(() => `${this.me().firstNames} ${this.me().lastNames}`);
  protected readonly isActive = computed(() => this.me().accountStatus === 'ACTIVE');

  protected readonly facts = computed<IdentityFact[]>(() => {
    const me = this.me();
    const facts: IdentityFact[] = [];
    if (me.role === 'STUDENT') {
      facts.push({ labelKey: 'profile.identity.legajo', value: me.legajo ?? '—' });
    } else if (me.legajo) {
      facts.push({ labelKey: 'profile.identity.legajo', value: me.legajo });
    }
    if (me.createdAt) {
      facts.push({
        labelKey: 'profile.identity.memberSince',
        value: new Date(me.createdAt).toLocaleDateString('es-AR'),
      });
    }
    return facts;
  });
}
