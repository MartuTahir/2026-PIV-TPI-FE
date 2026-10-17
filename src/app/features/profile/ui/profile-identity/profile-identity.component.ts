import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericImportButton,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MeResponse } from '../../../../core/models/auth.model';

/** One fact of the identity strip (legajo, member since, ...). */
interface IdentityFact {
  readonly labelKey: string;
  readonly value: string;
}

/**
 * Identity card at the top of the profile: avatar, name, role, email and account state,
 * the bio projected by the container, and a strip of facts that depends on the role
 * (students show their legajo). The photo can be changed or removed from its column.
 */
@Component({
  selector: 'app-profile-identity',
  standalone: true,
  imports: [
    GenericIcon,
    GenericAvatar,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericImportButton,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-card padding="none">
      <div class="banner" [class.fallback]="!me().bannerUrl || bannerImageError()">
        @if (me().bannerUrl && !bannerImageError()) {
          <img [src]="me().bannerUrl" alt="" (error)="markBannerUnavailable()" />
        }
        <div class="banner-actions">
          <generic-import-button
            variant="quiet"
            size="sm"
            [accept]="bannerAccept()"
            [disabled]="bannerBusy()"
            [label]="(bannerBusy() ? 'profile.banner.uploading' : 'profile.banner.change') | t"
            (filesSelected)="selectBanner($event[0])"
          />
          @if (me().bannerUrl) {
            <generic-button
              variant="quiet"
              size="sm"
              [destructive]="true"
              [disabled]="bannerBusy()"
              (click)="removeBanner()"
            >
              {{ 'profile.banner.remove' | t }}
            </generic-button>
          }
        </div>
      </div>

      @if (bannerError(); as message) {
        <div class="banner-status">
          <p class="banner-error" role="alert">{{ message }}</p>
        </div>
      }

      <section class="identity" aria-labelledby="profile-name">
        <div class="photo-col">
          <generic-avatar [name]="fullName()" [src]="me().avatarUrl ?? undefined" size="2xl" />
          <generic-import-button
            variant="quiet"
            size="sm"
            [accept]="photoAccept()"
            [disabled]="photoBusy()"
            [label]="(photoBusy() ? 'profile.photo.uploading' : 'profile.photo.change') | t"
            (filesSelected)="photoSelected.emit($event[0])"
          />
          @if (me().avatarUrl) {
            <generic-button
              variant="ghost"
              size="sm"
              [destructive]="true"
              [disabled]="photoBusy()"
              (click)="photoRemove.emit()"
            >
              {{ 'profile.photo.remove' | t }}
            </generic-button>
          }
          @if (photoError(); as message) {
            <p class="photo-error" role="alert">{{ message }}</p>
          }
        </div>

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
                    <generic-icon name="check" [size]="12" />
                    {{ 'profile.identity.verified' | t }}
                  </span>
                } @else {
                  <span class="unverified">{{ 'profile.identity.unverified' | t }}</span>
                }
              </p>
            </div>
            <generic-badge [tone]="isActive() ? 'success' : 'gold'" size="sm">
              @if (isActive()) {
                <generic-icon name="check" [size]="12" />
              }
              {{ 'profile.status.' + me().accountStatus | t }}
            </generic-badge>
          </div>

          <!-- Slot for the bio, between the header and the facts (as in the mock). -->
          <ng-content />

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
  /** `accept` of the photo picker, e.g. `image/jpeg,image/png`. */
  readonly photoAccept = input('image/*');
  /** True while a photo is being uploaded or removed. */
  readonly photoBusy = input(false);
  /** Message about the last failed photo change. */
  readonly photoError = input<string | null>(null);
  readonly bannerAccept = input('image/*');
  readonly bannerBusy = input(false);
  readonly bannerError = input<string | null>(null);

  /** The image the user picked; the container validates and uploads it. */
  readonly photoSelected = output<File>();
  readonly photoRemove = output<void>();
  readonly bannerSelected = output<File>();
  readonly bannerRemove = output<void>();

  protected readonly bannerImageError = signal(false);
  private previousBannerUrl: string | null | undefined;

  protected readonly fullName = computed(() => `${this.me().firstNames} ${this.me().lastNames}`);
  protected readonly isActive = computed(() => this.me().accountStatus === 'ACTIVE');

  constructor() {
    effect(() => {
      const bannerUrl = this.me().bannerUrl;
      if (bannerUrl === this.previousBannerUrl) return;
      this.previousBannerUrl = bannerUrl;
      untracked(() => this.bannerImageError.set(false));
    });
  }

  protected markBannerUnavailable(): void {
    this.bannerImageError.set(true);
  }

  protected selectBanner(file: File | undefined): void {
    if (!file) return;
    this.bannerImageError.set(false);
    this.bannerSelected.emit(file);
  }

  protected removeBanner(): void {
    this.bannerImageError.set(false);
    this.bannerRemove.emit();
  }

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
