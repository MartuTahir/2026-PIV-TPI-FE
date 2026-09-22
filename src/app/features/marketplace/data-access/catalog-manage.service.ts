import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { AuthService } from '../../../core/auth/auth.service';
import {
  ApplicableChallenges,
  BoostMode,
  CatalogOfferConfiguration,
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
  ConsumptionRule,
  CourseCatalogManageOffer,
  ItemType,
} from './catalog-manage.models';

/**
 * Temporary dev-only course id: the FE has no course selector yet, so every
 * manage call targets the course the backend seeds. Replace with a real
 * course context once course selection lands.
 */
export const DEFAULT_COURSE_ID = 'COURSE_PROG4_2026';

/**
 * Raw shape returned by tpi-market (`/api/market`). The backend is camelCase
 * end-to-end and names the display fields `name`/`description`, so this raw
 * shape is mapped to the FE `CourseCatalogManageOffer` model below.
 */
interface RawManageOfferConfiguration {
  charges?: number;
  applicableChallenges?: ApplicableChallenges;
  multiplier?: number;
  boostMode?: BoostMode;
  durationMinutes?: number;
  attempts?: number;
  consumptionRule?: ConsumptionRule;
  livesGranted?: number;
  effectSummary?: string;
}

/** Raw tpi-market manage offer. `totalStock`/`availableStock` null mean unlimited. */
interface RawManageOffer {
  id: number;
  courseId: string;
  templateId: string;
  itemType: ItemType;
  name: string;
  description?: string | null;
  coinPrice: number;
  totalStock?: number | null;
  availableStock?: number | null;
  unitsSold: number;
  limitedStock: boolean;
  active: boolean;
  configuration: RawManageOfferConfiguration;
  updatedAt?: string;
}

/**
 * Data access for the course catalog manage endpoints of tpi-market.
 *
 * Local dev has no API Gateway, so the backend requires the simulated gateway
 * identity headers. The role must be one of PROFESSOR / ADMIN / GESTOR
 * (`@PreAuthorize("hasAnyRole('PROFESSOR','ADMIN','GESTOR')")` on the backend).
 */
@Injectable({ providedIn: 'root' })
export class CatalogManageService {
  private readonly httpService = inject(HttpGenericService);
  private readonly authService = inject(AuthService);

  private catalogPath(courseId: string): string {
    return `/api/market/courses/${courseId}/catalog/manage`;
  }

  /** Simulated gateway identity headers required by tpi-market in local dev. */
  private identityHeaders(): Record<string, string> {
    const user = this.authService.currentUser();
    return {
      'X-Principal-Type': 'user',
      'X-User-Id': user?.id ?? '301',
      'X-User-Roles': user?.role ? user.role.toUpperCase() : 'PROFESSOR',
    };
  }

  /** Lists the catalog manage offers for a course. */
  getCatalog(courseId: string): Observable<CourseCatalogManageOffer[]> {
    return this.httpService
      .get<RawManageOffer[]>(this.catalogPath(courseId), { headers: this.identityHeaders() })
      .pipe(map(offers => offers.map(offer => this.mapOffer(offer))));
  }

  /** Publishes a new catalog offer for a course. */
  publish(
    courseId: string,
    payload: CatalogOfferPublishRequest,
  ): Observable<CourseCatalogManageOffer> {
    return this.httpService
      .post<RawManageOffer, CatalogOfferPublishRequest>(this.catalogPath(courseId), payload, {
        headers: this.identityHeaders(),
      })
      .pipe(map(offer => this.mapOffer(offer)));
  }

  /** Updates an existing catalog offer. Only mutable fields are sent. */
  update(
    courseId: string,
    offerId: number,
    payload: CatalogOfferUpdateRequest,
  ): Observable<CourseCatalogManageOffer> {
    return this.httpService
      .patch<RawManageOffer, CatalogOfferUpdateRequest>(
        `${this.catalogPath(courseId)}/${offerId}`,
        payload,
        { headers: this.identityHeaders() },
      )
      .pipe(map(offer => this.mapOffer(offer)));
  }

  private mapOffer(raw: RawManageOffer): CourseCatalogManageOffer {
    return {
      id: raw.id,
      courseId: raw.courseId,
      templateId: raw.templateId,
      itemType: raw.itemType,
      customName: raw.name,
      customDescription: raw.description ?? undefined,
      coinPrice: raw.coinPrice,
      totalStock: raw.totalStock ?? undefined,
      unitsSold: raw.unitsSold,
      // null means unlimited; 0 is a neutral display value until a richer model exists.
      availableStock: raw.availableStock ?? 0,
      active: raw.active,
      configuration: this.mapConfiguration(raw.configuration, raw.itemType),
    };
  }

  /** Rebuilds the discriminated configuration union by injecting `itemType` from the offer. */
  private mapConfiguration(
    raw: RawManageOfferConfiguration,
    itemType: ItemType,
  ): CatalogOfferConfiguration {
    switch (itemType) {
      case 'SHIELD':
        return {
          itemType,
          charges: raw.charges ?? 0,
          applicableChallenges: raw.applicableChallenges ?? 'ALL',
        };
      case 'LIFE':
        return { itemType, livesGranted: raw.livesGranted ?? 1 };
      case 'BOOST_XP':
      case 'BOOST_COINS':
        return {
          itemType,
          multiplier: raw.multiplier ?? 1,
          boostMode: raw.boostMode ?? 'PER_EXAM',
          durationMinutes: raw.durationMinutes,
          attempts: raw.attempts,
          consumptionRule: raw.consumptionRule ?? 'ALWAYS_CONSUME',
        };
    }
  }
}
