import { HttpContext } from '@angular/common/http';
import { computed, effect, inject, Injectable, Injector, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';

import { filter, map, Observable, of } from 'rxjs';

import { AccentService } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../http';
import { API } from '../config/api.config';
import { SKIP_ERROR_TOAST } from '../interceptors/auth-context.tokens';
import { PublicOrganization } from './organization.models';
import { isOrganizationBrandedScreen } from './organization-route.util';

interface OrganizationResourceState {
  slug: string | null;
  status: string;
  value: PublicOrganization | null;
  error: Error | undefined;
}

/** Loads public organization context and applies its brand to the UI kit tokens. */
@Injectable({ providedIn: 'root' })
export class OrganizationContextService {
  private readonly http = inject(HttpGenericService);
  private readonly injector = inject(Injector);
  private readonly accent = inject(AccentService);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** The sign-in, registration and recovery screens always show the organization colour. */
  private readonly onBrandedScreen = computed(() => isOrganizationBrandedScreen(this.url()));
  private readonly currentOrganization = signal<PublicOrganization | null>(null);
  private readonly revisionState = signal(0);
  private readonly requestedSlug = signal<string | null>(null);
  private readonly organizationResource = this.http.resource<PublicOrganization>(
    () => {
      const slug = this.requestedSlug();
      if (!slug) return undefined;
      return {
        url: API.publicOrganization(slug),
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      };
    },
    { parse: (value: unknown) => this.parseOrganization(value) },
  );
  private readonly resourceState = computed<OrganizationResourceState>(() => {
    const status = this.organizationResource.status();
    return {
      slug: this.requestedSlug(),
      status,
      value: status === 'error' ? null : (this.organizationResource.value() ?? null),
      error: this.organizationResource.error(),
    };
  });
  readonly organization = this.currentOrganization.asReadonly();
  readonly slug = computed(() => this.currentOrganization()?.slug ?? null);
  readonly revision = this.revisionState.asReadonly();

  constructor() {
    // Resetting the personal accent, or discarding an unsaved preview, leaves nothing on screen:
    // the organization colour comes back instead of the theme's own.
    effect(() => {
      const color = this.currentOrganization()?.primaryColor;
      if (color && this.accent.accent() === null && this.accent.active() === null) {
        untracked(() => this.accent.preview(color));
      }
    });
    // Moving between a sign-in screen and the rest of the app changes who wins: see
    // `syncBrandAccent`.
    effect(() => {
      const organization = this.currentOrganization();
      this.onBrandedScreen();
      if (organization?.primaryColor) untracked(() => this.syncBrandAccent(organization));
    });
  }

  /** Loads one organization and shares its resource with concurrent route activations. */
  load(slug: string): Observable<PublicOrganization> {
    const active = this.currentOrganization();
    if (active?.slug === slug) {
      this.requestedSlug.set(slug);
      return of(active);
    }

    return new Observable<PublicOrganization>(subscriber => {
      if (this.requestedSlug() !== slug) {
        if (this.currentOrganization()) this.clear();
        this.requestedSlug.set(slug);
      } else if (this.organizationResource.status() === 'error') {
        this.organizationResource.reload();
      }

      let requestStarted =
        this.organizationResource.status() === 'loading' ||
        this.organizationResource.status() === 'reloading';
      const stateEffect = effect(
        () => {
          const state = this.resourceState();
          if (state.slug !== slug) return;
          if (state.status === 'loading' || state.status === 'reloading') requestStarted = true;
          if (requestStarted && state.status === 'error') {
            subscriber.error(state.error ?? new Error('Organization bootstrap failed.'));
            return;
          }
          const organization = state.value;
          if (state.status !== 'resolved' || organization?.slug !== slug) return;
          this.applyOrganization(organization);
          subscriber.next(organization);
          subscriber.complete();
        },
        { injector: this.injector },
      );
      return () => stateEffect.destroy();
    });
  }

  /** Clears the organization brand while preserving the person's saved accent and theme. */
  clear(): void {
    if (!this.currentOrganization() && this.requestedSlug() === null) return;
    this.currentOrganization.set(null);
    this.requestedSlug.set(null);
    this.revisionState.update(revision => revision + 1);
    this.accent.discardPreview();
  }

  private applyOrganization(organization: PublicOrganization): void {
    if (this.requestedSlug() !== organization.slug) return;
    if (this.currentOrganization()?.slug !== organization.slug) {
      this.accent.discardPreview();
      this.currentOrganization.set(organization);
      this.revisionState.update(revision => revision + 1);
    } else {
      this.currentOrganization.set(organization);
    }
    if (organization.primaryColor) this.syncBrandAccent(organization);
    else this.accent.discardPreview();
  }

  /**
   * On the sign-in, registration and recovery screens the organization colour is the brand, so it
   * shows even if this browser holds a personal accent. Everywhere else the personal accent wins
   * and the organization colour only fills in when there is none.
   */
  private syncBrandAccent(organization: PublicOrganization): void {
    const color = organization.primaryColor;
    if (!color) return;
    if (this.isBrandedTarget() || this.accent.accent() === null) {
      this.accent.preview(color);
    } else {
      this.accent.discardPreview();
    }
  }

  /**
   * The screen being opened while a navigation is still running (the guard that loads the
   * organization runs before it ends), or the one on screen.
   */
  private isBrandedTarget(): boolean {
    const target = this.router.currentNavigation()?.extractedUrl;
    return target
      ? isOrganizationBrandedScreen(this.router.serializeUrl(target))
      : this.onBrandedScreen();
  }

  private parseOrganization(value: unknown): PublicOrganization {
    if (
      typeof value !== 'object' ||
      value === null ||
      typeof (value as Record<string, unknown>)['slug'] !== 'string'
    ) {
      throw new Error('Organization bootstrap returned an invalid response.');
    }
    const organization = value as PublicOrganization;
    if (organization.slug !== this.requestedSlug()) {
      throw new Error('Organization bootstrap returned a different slug.');
    }
    return organization;
  }
}
