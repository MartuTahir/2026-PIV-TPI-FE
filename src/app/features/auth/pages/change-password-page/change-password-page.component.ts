import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericCallout, GenericCard, GenericSubtitle, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ChangePasswordFormComponent } from '../../ui/change-password-form/change-password-form.component';

/** `/change-password`: where the forced change lands; the profile opens the same form in a drawer. */
@Component({
  selector: 'app-change-password-page',
  standalone: true,
  imports: [
    ChangePasswordFormComponent,
    GenericCallout,
    GenericCard,
    GenericSubtitle,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './change-password-page.component.html',
  styleUrl: './change-password-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordPageComponent {
  private readonly tokenStore = inject(TokenStoreService);

  protected readonly forced = computed(() => this.tokenStore.mustChangePassword());
}
