import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
/**
 * Shown instead of a Course Cohort page when the authenticated user does not
 * belong to that cohort. Never renders any information about the cohort
 * itself, since a missing cohort and a lack of access are indistinguishable
 * by design (see the backend's membership contract).
 */
@Component({
  selector: 'app-access-denied-page',
  standalone: true,
  imports: [TPipe, GenericButton, GenericIcon],
  template: `
    <section class="access-denied">
      <span class="icon" aria-hidden="true">
        <generic-icon name="lock" [size]="48" />
      </span>

      <h1 tabindex="-1" #heading>{{ 'courses.accessDenied.accesoDenegado' | t }}</h1>

      <p>
        {{ 'courses.accessDenied.noTenesPermisosParaAcceder' | t }}
      </p>

      <div class="actions">
        <generic-button variant="cyan" size="md" (click)="goToCourses()">
          {{ 'courses.accessDenied.volverAMisCursos' | t }}
        </generic-button>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .access-denied {
        max-width: 32rem;
        margin: 4rem auto;
        padding: 2rem;
        text-align: center;
        display: grid;
        justify-items: center;
        gap: 1rem;
      }

      .icon {
        color: var(--tpi-text-secondary, #4b5563);
      }

      h1 {
        margin: 0;
        color: var(--tpi-text, inherit);
      }

      h1:focus {
        outline: 2px solid var(--tpi-primary, #00fff7);
        outline-offset: 4px;
      }

      p {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .actions {
        margin-top: 1rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessDeniedPageComponent implements AfterViewInit {
  private readonly router = inject(Router);

  readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  /**
   * Moves focus to the page heading once rendered, so screen reader and
   * keyboard users are placed on the new content right after the redirect
   * instead of losing their focus position.
   */
  ngAfterViewInit(): void {
    this.heading().nativeElement.focus();
  }

  goToCourses(): void {
    void this.router.navigate(['/courses']);
  }
}
