import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of, switchMap } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import {
  ActivationRequest,
  CaseDraft,
  CaseSuggestion,
  CorpusCase,
  CorpusCategory,
  CorpusDataset,
  CorpusFilter,
  CorpusPage,
  CorpusSuggestions,
  CorpusWrite,
  GoldenVersion,
  GoldenWrite,
  ModerationRouting,
  PolicyActivation,
  PolicyDraft,
  PolicyPreview,
  PolicyVersion,
  PolicyVersions,
  ProviderCalibration,
  ProviderResponses,
  Severity,
  toActivation,
  toActivationRequest,
  toCalibration,
  toCasePatch,
  toCaseRequest,
  toCategories,
  toCorpusPage,
  toCorpusWrite,
  toGoldenVersions,
  toGoldenWrite,
  toPolicyVersion,
  toPolicyVersions,
  toPreview,
  toResponses,
  toRouting,
  toSuggestions,
  toVersionRequest,
  WireActivation,
  WireCalibration,
  WireCategories,
  WireCorpusPage,
  WireCorpusWrite,
  WireGoldenVersions,
  WirePolicyVersion,
  WirePolicyVersions,
  WirePreview,
  WireResponses,
  WireRouting,
  WireSuggestions,
} from './moderation.models';

/** Moderation administration of llm-service, through the Gateway (`/api/llm/admin/moderation`). */
export const MODERATION_BASE = '/llm/admin/moderation';

/** Largest page the corpus API serves. */
const MAX_PAGE = 100;

/**
 * Keys of these bodies are data (provider ids, corpus categories), so the global case converter is
 * skipped, and every screen shows its own failure in context instead of a generic toast.
 */
const wire = (): HttpContext => skipCaseConversion().set(SKIP_ERROR_TOAST, true);

/**
 * @param filter dataset, category and severity, each optional
 * @param page zero-based page
 * @param size cases per page (1 to 100)
 * @returns the query string parameters of `GET /corpus/cases`
 */
export function corpusParams(
  filter: CorpusFilter,
  page: number,
  size: number,
): Record<string, string | number> {
  const params: Record<string, string | number> = { page, size };
  if (filter.dataset) params['dataset'] = filter.dataset;
  if (filter.category) params['category'] = filter.category;
  if (filter.severity) params['severity'] = filter.severity;
  return params;
}

/**
 * Calls of the moderation administration: the corpus the moderator is calibrated and examined
 * with (MOD-H09), the versions of its policy (MOD-H10) and the golden set (MOD-H12). Reads are
 * `httpResource`s; writes are Observables for the button that triggers them.
 */
@Injectable({ providedIn: 'root' })
export class ModerationAdminService {
  private readonly http = inject(HttpGenericService);

  /** @returns routing mode, order and state of the moderation providers */
  routingResource(): HttpResourceRef<ModerationRouting | undefined> {
    return this.http.resource<ModerationRouting>(
      () => ({ url: `${MODERATION_BASE}/providers`, context: wire() }),
      { parse: raw => toRouting(raw as WireRouting) },
    );
  }

  /** @returns the twelve corpus categories with severity, protection and case counts */
  categoriesResource(): HttpResourceRef<readonly CorpusCategory[]> {
    return this.http.resource<readonly CorpusCategory[]>(
      () => ({ url: `${MODERATION_BASE}/corpus/categories`, context: wire() }),
      { defaultValue: [], parse: raw => toCategories(raw as WireCategories) },
    ) as HttpResourceRef<readonly CorpusCategory[]>;
  }

  /**
   * @param request filter and page; `undefined` pauses the resource
   * @returns one page of corpus cases and the current corpus version
   */
  casesResource(
    request: () => { filter: CorpusFilter; page: number; size: number } | undefined,
  ): HttpResourceRef<CorpusPage | undefined> {
    return this.http.resource<CorpusPage>(
      () => {
        const current = request();
        return current
          ? {
              url: `${MODERATION_BASE}/corpus/cases`,
              params: corpusParams(current.filter, current.page, current.size),
              context: wire(),
            }
          : undefined;
      },
      { parse: raw => toCorpusPage(raw as WireCorpusPage) },
    );
  }

  /**
   * @param query text to look for; below two letters or digits the resource stays idle
   * @returns up to ten matching cases and categories
   */
  suggestionsResource(query: () => string): HttpResourceRef<CorpusSuggestions | undefined> {
    return this.http.resource<CorpusSuggestions>(
      () => {
        const q = query().trim();
        return q.replace(/[^\p{L}\p{N}]/gu, '').length >= 2
          ? { url: `${MODERATION_BASE}/corpus/suggestions`, params: { q }, context: wire() }
          : undefined;
      },
      { parse: raw => toSuggestions(raw as WireSuggestions) },
    );
  }

  /**
   * Finds a case by its reference (`g-032`), reading the set page by page: the exam names failed
   * cases only by reference.
   *
   * @param dataset set the case belongs to
   * @param ref human reference of the case
   * @returns the case, or `null` when no page holds it
   */
  findCaseByRef(dataset: CorpusDataset, ref: string): Observable<CorpusCase | null> {
    const filter: CorpusFilter = { dataset, category: null, severity: null };
    const pageOf = (page: number): Observable<CorpusCase | null> =>
      this.http
        .get<WireCorpusPage>(`${MODERATION_BASE}/corpus/cases`, {
          params: corpusParams(filter, page, MAX_PAGE),
          context: wire(),
        })
        .pipe(
          switchMap(raw => {
            const read = toCorpusPage(raw);
            const found = read.items.find(item => item.caseRef === ref) ?? null;
            const more = (page + 1) * MAX_PAGE < read.total;
            return found || !more ? of(found) : pageOf(page + 1);
          }),
        );
    return pageOf(0);
  }

  /**
   * There is no read by id: a category holds a few dozen cases at most, so its whole page is
   * fetched and the case picked from it.
   *
   * @param suggestion a case the search suggested
   * @returns the full case, or `null` when it no longer exists
   */
  findCase(suggestion: CaseSuggestion): Observable<CorpusCase | null> {
    return this.http
      .get<WireCorpusPage>(`${MODERATION_BASE}/corpus/cases`, {
        params: corpusParams(
          { dataset: suggestion.dataset, category: suggestion.category, severity: null },
          0,
          MAX_PAGE,
        ),
        context: wire(),
      })
      .pipe(map(raw => toCorpusPage(raw).items.find(item => item.id === suggestion.id) ?? null));
  }

  /**
   * @param draft the new case
   * @param severity the severity of its category
   * @returns the saved case (`c-NNN`) and the new corpus version
   */
  createCase(draft: CaseDraft, severity: Severity): Observable<CorpusWrite> {
    return this.http
      .post<WireCorpusWrite>(`${MODERATION_BASE}/corpus/cases`, toCaseRequest(draft, severity), {
        context: wire(),
      })
      .pipe(map(toCorpusWrite));
  }

  /**
   * @param before the case as loaded
   * @param draft the edited case
   * @param severity the severity of its category
   * @returns the saved case and the new corpus version, or `null` when nothing changed
   */
  updateCase(
    before: CorpusCase,
    draft: CaseDraft,
    severity: Severity,
  ): Observable<CorpusWrite> | null {
    const patch = toCasePatch(before, draft, severity);
    if (!patch) return null;
    return this.http
      .patch<WireCorpusWrite>(
        `${MODERATION_BASE}/corpus/cases/${encodeURIComponent(before.id)}`,
        patch,
        { context: wire() },
      )
      .pipe(map(toCorpusWrite));
  }

  /**
   * @param id case to delete (calibration set only)
   * @param reason why it goes; kept in the corpus audit
   * @returns the deleted case and the new corpus version
   */
  deleteCase(id: string, reason: string): Observable<CorpusWrite> {
    return this.http
      .deleteWithBody<WireCorpusWrite>(
        `${MODERATION_BASE}/corpus/cases/${encodeURIComponent(id)}`,
        { reason: reason.trim() },
        { context: wire() },
      )
      .pipe(map(toCorpusWrite));
  }

  /**
   * @param dataset set to export
   * @returns the `.jsonl` the CI uses, one case per line
   */
  exportCorpus(dataset: CorpusDataset): Observable<Blob> {
    return this.http.getBlob(`${MODERATION_BASE}/corpus/export`, {
      params: { dataset },
      context: wire(),
    });
  }

  /** @returns the golden versions, newest last as the service orders them, with their changes */
  goldenVersionsResource(): HttpResourceRef<readonly GoldenVersion[]> {
    return this.http.resource<readonly GoldenVersion[]>(
      () => ({ url: `${MODERATION_BASE}/golden/versions`, context: wire() }),
      { defaultValue: [], parse: raw => toGoldenVersions(raw as WireGoldenVersions) },
    ) as HttpResourceRef<readonly GoldenVersion[]>;
  }

  /**
   * @param draft the new exam case
   * @param severity the severity of its category
   * @returns the saved case (`g-NNN`), the new golden version and the corpus version
   */
  addGoldenCase(draft: CaseDraft, severity: Severity): Observable<GoldenWrite> {
    return this.http
      .post<WireCorpusWrite>(`${MODERATION_BASE}/golden/cases`, toCaseRequest(draft, severity), {
        context: wire(),
      })
      .pipe(map(toGoldenWrite));
  }

  /** @returns the saved policy versions and which one rules */
  versionsResource(): HttpResourceRef<PolicyVersions | undefined> {
    return this.http.resource<PolicyVersions>(
      () => ({ url: `${MODERATION_BASE}/policy/versions`, context: wire() }),
      { parse: raw => toPolicyVersions(raw as WirePolicyVersions) },
    );
  }

  /** @returns every activation and rollback, newest first */
  activationsResource(): HttpResourceRef<readonly PolicyActivation[]> {
    return this.http.resource<readonly PolicyActivation[]>(
      () => ({ url: `${MODERATION_BASE}/policy/activations`, context: wire() }),
      {
        defaultValue: [],
        parse: raw => ((raw as { items?: WireActivation[] }).items ?? []).map(toActivation),
      },
    ) as HttpResourceRef<readonly PolicyActivation[]>;
  }

  /** @returns stored and missing provider answers over the corpus, by provider */
  responsesResource(): HttpResourceRef<readonly ProviderResponses[]> {
    return this.http.resource<readonly ProviderResponses[]>(
      () => ({ url: `${MODERATION_BASE}/policy/responses`, context: wire() }),
      { defaultValue: [], parse: raw => toResponses(raw as WireResponses) },
    ) as HttpResourceRef<readonly ProviderResponses[]>;
  }

  /**
   * Asks the provider for every answer still missing. Each call spends the provider's quota, so
   * the service only starts when `confirmedCalls` matches what is missing right now.
   *
   * @param provider provider id
   * @param confirmedCalls the exact number of calls the admin saw and confirmed
   * @returns the updated status of every provider
   */
  completeResponses(provider: string, confirmedCalls: number): Observable<ProviderResponses[]> {
    return this.http
      .post<WireResponses>(
        `${MODERATION_BASE}/policy/responses/completions`,
        { provider, dataset: 'ALL', confirmed_calls: confirmedCalls },
        { context: wire() },
      )
      .pipe(map(toResponses));
  }

  /** @returns the recommended thresholds and category maps over the stored answers */
  calibrate(): Observable<ProviderCalibration[]> {
    return this.http
      .post<WireCalibration>(`${MODERATION_BASE}/policy/calibrations`, {}, { context: wire() })
      .pipe(map(toCalibration));
  }

  /**
   * @param draft thresholds, provider maps, category map and reason
   * @returns the saved version; saving never activates it
   */
  createVersion(draft: PolicyDraft): Observable<PolicyVersion> {
    return this.http
      .post<WirePolicyVersion>(`${MODERATION_BASE}/policy/versions`, toVersionRequest(draft), {
        context: wire(),
      })
      .pipe(map(toPolicyVersion));
  }

  /**
   * Examines a version against the golden set (and stores the exam activation needs).
   *
   * @param version policy version
   * @returns the diff with the ruling policy and the exam of every provider
   */
  preview(version: number): Observable<PolicyPreview> {
    return this.http
      .get<WirePreview>(`${MODERATION_BASE}/policy/versions/${version}/preview`, {
        context: wire(),
      })
      .pipe(map(toPreview));
  }

  /**
   * @param request version, the one the admin saw ruling, reason and exception
   * @param idempotencyKey one UUID per attempt: a retry returns the same activation
   * @returns the recorded activation or rollback
   */
  activate(request: ActivationRequest, idempotencyKey: string): Observable<PolicyActivation> {
    return this.http
      .post<WireActivation>(`${MODERATION_BASE}/policy/activations`, toActivationRequest(request), {
        headers: { 'Idempotency-Key': idempotencyKey },
        context: wire(),
      })
      .pipe(map(toActivation));
  }
}
