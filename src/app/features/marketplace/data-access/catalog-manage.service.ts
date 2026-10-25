import { Injectable, inject } from '@angular/core';
import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  ApplicableChallenges,
  BaseTemplate,
  BoostMode,
  CatalogOfferConfiguration,
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
  ConsumptionRule,
  CourseCatalogManageOffer,
  ItemType,
} from './catalog-manage.models';
import { itemIconOf } from './item-icon';
import { marketProblemOf } from './market-api-error';

/**
 * Raw shape returned by tpi-market (`/api/market`), after the case-converter
 * interceptor has turned its snake_case keys into camelCase. The backend names
 * the display fields `name`/`description`, so this raw shape is mapped to the
 * FE `CourseCatalogManageOffer` model below.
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
  publicationExpiresAt?: string | null;
  publicationDurationMinutes?: number | null;
  publicationRemainingMinutes?: number | null;
  publicationExpiredAt?: string | null;
  configuration: RawManageOfferConfiguration;
  /** Absent on a tpi-market older than DEC-046. */
  iconShape?: number | null;
  iconVariant?: string | null;
  updatedAt?: string;
}

/** Rebuilds the discriminated configuration union by injecting `itemType` from the offer. */
export function mapConfiguration(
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
        consumptionRule: raw.consumptionRule,
      };
  }
}

/** Maps a raw tpi-market manage offer to the FE model. Exported for focused unit testing. */
export function mapOffer(raw: RawManageOffer): CourseCatalogManageOffer {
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
    // null means unlimited stock; keep it undefined rather than a misleading 0.
    availableStock: raw.availableStock ?? undefined,
    active: raw.active,
    publicationExpiresAt: raw.publicationExpiresAt ?? undefined,
    publicationDurationMinutes: raw.publicationDurationMinutes ?? undefined,
    publicationRemainingMinutes: raw.publicationRemainingMinutes ?? undefined,
    publicationExpiredAt: raw.publicationExpiredAt ?? undefined,
    configuration: mapConfiguration(raw.configuration, raw.itemType),
    icon: itemIconOf(raw.itemType, raw, raw.configuration),
    effectSummary: raw.configuration.effectSummary,
    updatedAt: raw.updatedAt,
  };
}

/** Field-level errors keyed by the flat field name the offer form understands. */
export type ApiFieldErrors = Record<string, string>;

/** Parsed shape of a tpi-market problem+json error response. */
export interface ApiErrorDetails {
  /** Human-readable explanation of the problem (RFC 9457 `detail`). */
  detail?: string;
  /** Field errors keyed by field name, with the `configuration.` prefix stripped. */
  fieldErrors: ApiFieldErrors;
}

/**
 * Maps a tpi-market error (usually the `ApiError` thrown by `authInterceptor`,
 * see {@link marketProblemOf}) with a problem+json body
 * (`{ detail, errors: [{ field, message }] }`) into a shape the offer form
 * can apply directly to its fields. Exported for focused unit testing.
 */
export function mapApiError(error: unknown): ApiErrorDetails {
  const problem = marketProblemOf(error);
  const fieldErrors: ApiFieldErrors = {};
  for (const fieldError of problem?.errors ?? []) {
    const field = fieldError.field.replace(/^configuration\./, '');
    fieldErrors[field] = fieldError.message;
  }
  return { detail: problem?.detail, fieldErrors };
}

/**
 * Data access for the course catalog manage endpoints of tpi-market.
 * Requires the calling user to have the PROFESSOR, ADMIN or GESTOR role;
 * in local dev the identity headers are injected by `proxy.conf.json`
 * (there is no API Gateway running locally).
 */
@Injectable({ providedIn: 'root' })
export class CatalogManageService {
  private readonly httpService = inject(HttpGenericService);

  private catalogPath(courseId: string): string {
    return `/api/market/courses/${courseId}/catalog/manage`;
  }

  /** Reactive query for a course's catalog manage offers; re-fetches when `courseId()` changes. */
  catalogResource(
    courseId: () => string | undefined,
  ): HttpResourceRef<RawManageOffer[] | undefined> {
    return this.httpService.resource<RawManageOffer[]>(() => {
      const id = courseId();
      return id
        ? {
            url: this.catalogPath(id),
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined;
    });
  }

  /**
   * Reactive query for the platform-wide base templates professors curate offers from (US-945).
   * Stays idle (no request) while `enabled()` is false, e.g. when the caller
   * lacks `editCourseCatalog` and the page must not hit tpi-market at all.
   */
  templatesResource(
    enabled: () => boolean = () => true,
  ): HttpResourceRef<BaseTemplate[] | undefined> {
    return this.httpService.resource<BaseTemplate[]>(() =>
      enabled()
        ? {
            url: '/api/market/templates',
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined,
    );
  }

  /** Publishes a new catalog offer for a course. */
  publish(
    courseId: string,
    payload: CatalogOfferPublishRequest,
  ): Observable<CourseCatalogManageOffer> {
    return this.httpService
      .post<RawManageOffer, CatalogOfferPublishRequest>(this.catalogPath(courseId), payload)
      .pipe(map(offer => mapOffer(offer)));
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
      )
      .pipe(map(offer => mapOffer(offer)));
  }
}
