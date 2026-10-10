import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { NodeMaterial } from '../../data-access/roadmap/roadmap.models';
import { isMaterialUrlExpired, openableUrlOf } from '../../domain/material-access';
import { materialTypeLabel } from '../labels';

/**
 * How a student reaches the material Courses holds for a content node (T-42.3). Every state is
 * written in text, never only as color: published shows title, type and an "Abrir material" link;
 * a draft and an unavailable material say so; no material shows nothing.
 *
 * The material opens in a NEW TAB with the signed URL Courses returned. No iframe on purpose: the
 * embedded mode is evaluated once Courses confirms its URLs can be embedded (Content-Disposition /
 * X-Frame-Options); embedding a third-party URL without knowing that is a risk. Only absolute
 * `https://` or `http://` URLs are linked (the platform storage signs plain http over the tailnet).
 *
 * It is reusable (T-46.3 listens to `opened` to mark the reading). When the URL is expired, or
 * about to be, the click is cancelled and `renewalRequested` asks the parent for a fresh one.
 */
@Component({
  selector: 'app-material-access',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericCallout, TPipe],
  styles: `
    .material {
      display: grid;
      gap: 0.5rem;
      margin: 0 0 1rem;
      font-size: 0.875rem;
      color: var(--text-primary);
    }
    .material-title {
      margin: 0;
      font-weight: 600;
    }
    .material-link {
      justify-self: start;
      min-height: 1.5rem;
      color: var(--accent-primary-fill);
      text-decoration: underline;
    }
    .material-link:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
    .material-error {
      margin: 0;
      font-weight: 600;
    }
  `,
  template: `
    @if (material(); as m) {
      <section class="material" [attr.aria-label]="'materialAccess.aria' | t">
        @switch (view()) {
          @case ('published') {
            <p class="material-title">{{ m.title }}</p>
            @if (m.type; as type) {
              <generic-badge tone="cyan" size="sm">{{ typeLabel(type) }}</generic-badge>
            }
            <a
              class="material-link"
              [href]="url()"
              target="_blank"
              rel="noopener noreferrer"
              [attr.aria-label]="linkLabel()"
              (click)="onOpen($event)"
            >
              {{ 'materialAccess.open' | t }}
            </a>
          }
          @case ('draft') {
            <generic-callout tone="warning" [title]="m.title ?? ('materialAccess.material' | t)">
              {{ 'materialAccess.draftBody' | t }}
            </generic-callout>
          }
          @default {
            <generic-callout tone="info" [title]="'materialAccess.material' | t">
              {{ 'materialAccess.unavailable' | t }}
            </generic-callout>
          }
        }
        @if (failed()) {
          <p class="material-error" role="alert">{{ 'materialAccess.failed' | t }}</p>
        }
      </section>
    }
  `,
})
export class MaterialAccessComponent {
  private readonly i18n = inject(I18nPort);

  /** Material of the node; absent when it has none linked, and then nothing is shown. */
  readonly material = input<NodeMaterial | undefined>();
  /** Whether the last attempt to open it failed, so the message is shown. */
  readonly failed = input(false);
  /** Clock used to tell whether the URL expired; replaceable in tests. */
  readonly now = input<() => number>(() => Date.now());

  /** The student opened the material (the browser opens the new tab). */
  readonly opened = output<void>();
  /** The URL is expired or about to be: the parent must fetch the node detail again and open the new one. */
  readonly renewalRequested = output<void>();

  protected readonly url = computed(() => openableUrlOf(this.material()));

  /** What to show: a published material without an openable URL reads as unavailable. */
  protected readonly view = computed((): 'published' | 'draft' | 'unavailable' => {
    const status = this.material()?.status;
    if (status === 'published') return this.url() ? 'published' : 'unavailable';
    return status === 'draft' ? 'draft' : 'unavailable';
  });

  protected readonly linkLabel = computed(() => {
    this.i18n.lang();
    const title = this.material()?.title;
    const open = title
      ? this.i18n.t('materialAccess.openNamed', { title })
      : this.i18n.t('materialAccess.open');
    return `${open} ${this.i18n.t('materialAccess.newTab')}`;
  });

  protected typeLabel(type: string): string {
    this.i18n.lang();
    return materialTypeLabel(this.i18n, type);
  }

  protected onOpen(event: MouseEvent): void {
    if (isMaterialUrlExpired(this.material()?.accessUrlExpiresAt, this.now()())) {
      event.preventDefault();
      this.renewalRequested.emit();
      return;
    }
    this.opened.emit();
  }
}
