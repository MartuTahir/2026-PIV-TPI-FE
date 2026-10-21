import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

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

  ngAfterViewInit(): void {
    this.container().nativeElement.focus();
  }
}
