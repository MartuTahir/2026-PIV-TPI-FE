import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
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
  organizationLogoSrc,
} from '../../data-access/platform-organizations.models';

/** Icon tone per review reason; the group title carries the meaning, the icon only reinforces it. */
const TONES: Record<AttentionKind, 'warning' | 'info' | 'neutral'> = {
  incompleteBranding: 'warning',
  noDomains: 'info',
  suspended: 'neutral',
};

/** Keeps heading ids unique if the list is ever rendered twice on one page. */
let nextInstance = 0;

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
  /** Branding is written with the creation permission. */
  readonly canEditBrand = input(false);
  /** Allowed email domains have their own permission. */
  readonly canManageDomains = input(false);
  readonly canSuspend = input(false);
  /** Organization whose status is changing; every status action waits while one runs. */
  readonly busyId = input<string | null>(null);
  readonly reactivate = output<PlatformOrganization>();

  protected readonly idPrefix = `attention-${nextInstance++}`;
  protected readonly tones = TONES;
  protected readonly brandName = organizationBrandName;
  protected readonly logoSrc = organizationLogoSrc;
  private readonly title = viewChild.required('title', { read: ElementRef });

  /** Setup gaps open the detail in edit mode for those who may fix them; everyone else gets the read-only view. */
  protected editsInPlace(kind: AttentionKind): boolean {
    if (kind === 'incompleteBranding') return this.canEditBrand();
    if (kind === 'noDomains') return this.canManageDomains();
    return false;
  }

  /** Lands keyboard focus on the list after the row that had it leaves. */
  focusTitle(): void {
    (this.title().nativeElement as HTMLElement).focus();
  }
}
