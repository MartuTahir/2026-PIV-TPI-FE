import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericAvatar,
  GenericButton,
  GenericButtonStyle,
  GenericStatusIcon,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AttentionGroup, AttentionKind } from '../../data-access/organization-attention';
import {
  PlatformOrganization,
  organizationBrandName,
} from '../../data-access/platform-organizations.models';

/** Icon tone per review reason; the group title carries the meaning, the icon only reinforces it. */
const TONES: Record<AttentionKind, 'warning' | 'info' | 'neutral'> = {
  incompleteBranding: 'warning',
  noDomains: 'info',
  suspended: 'neutral',
};

/** Platform home review list: organizations grouped by what needs a look, each with its next step. */
@Component({
  selector: 'app-organization-attention-list',
  imports: [
    GenericAvatar,
    GenericButton,
    GenericButtonStyle,
    GenericStatusIcon,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './organization-attention-list.component.html',
  styleUrl: './organization-attention-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationAttentionListComponent {
  readonly groups = input.required<readonly AttentionGroup[]>();
  readonly canEdit = input(false);
  readonly canSuspend = input(false);
  /** Organization whose status is changing; every status action waits while one runs. */
  readonly busyId = input<string | null>(null);
  readonly reactivate = output<PlatformOrganization>();

  protected tone(kind: AttentionKind): 'warning' | 'info' | 'neutral' {
    return TONES[kind];
  }

  /** Setup gaps open the detail in edit mode for those who may edit; everyone else gets the read-only view. */
  protected editsInPlace(kind: AttentionKind): boolean {
    return kind !== 'suspended' && this.canEdit();
  }

  protected readonly brandName = organizationBrandName;
}
