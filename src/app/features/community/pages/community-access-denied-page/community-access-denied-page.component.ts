import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericEmptyState } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';

/**
 * Access denied page shown when a user is not an authorized member of the cohort community.
 */
@Component({
  selector: 'app-community-access-denied-page',
  standalone: true,
  imports: [GenericEmptyState, GenericButtonStyle, RouterLink, TPipe],
  templateUrl: './community-access-denied-page.component.html',
  styleUrl: './community-access-denied-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityAccessDeniedPageComponent implements AfterViewInit {
  readonly container = viewChild.required<ElementRef<HTMLElement>>('container');

  constructor() {
    const i18n = inject(I18nPort);
    const cohortId = inject(ActivatedRoute).snapshot.paramMap.get('cohortId');
    // The route title ends the trail; Comunidad goes in front of it, like on the other screens.
    inject(BreadcrumbService).bindPageCrumbs(
      () =>
        cohortId
          ? [{ label: i18n.t('community.title'), path: `/courses/${cohortId}/community` }]
          : [],
      'before',
    );
  }

  ngAfterViewInit(): void {
    this.container().nativeElement.focus();
  }
}
