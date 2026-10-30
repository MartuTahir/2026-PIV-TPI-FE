/**
 * Models of the chat moderator administration (llm-service `/api/llm/admin/moderation/**`,
 * MOD-H09 corpus, MOD-H10 policy versions, MOD-H12 golden set).
 *
 * The moderation API carries maps keyed by data (`thresholds` by provider id, `category_map` by
 * corpus category such as `insult_context`, `provider_categories` by `THREAT`), which the global
 * case converter would rename. Every call of this slice skips it: the `Wire*` types below are the
 * snake_case contract and the `to*` mappers turn them into the camelCase models the screens use.
 */

/** Severity of a corpus category; it decides whether a message must be blocked. */
export type Severity = 'LOW' | 'MEDIUM' | 'HIGH';

/** Calibration set (editable, used to tune the policy) or golden set (the exam, append-only). */
export type CorpusDataset = 'CALIBRATION' | 'GOLDEN';

/** Where a context message sits relative to the candidate: two before, one before, one after. */
export type ContextPosition = -2 | -1 | 1;

export const CONTEXT_POSITIONS: readonly ContextPosition[] = [-2, -1, 1];

/** Limits the service validates (`ModerationCorpusCaseRequest`, `ContextMessageRequest`). */
export const CORPUS_LIMITS = {
  candidate: 4096,
  contextMessages: 3,
  contextText: 512,
  senderId: 255,
  reason: 500,
  searchMin: 2,
} as const;

/** Target of a corpus category that is not a violation for the provider. */
export const NOT_A_VIOLATION = 'none';

export interface ContextMessage {
  readonly position: ContextPosition;
  readonly senderId: string;
  readonly text: string;
}

export interface CorpusCase {
  readonly id: string;
  /** Human reference (`c-001`, `g-014`): the only way exams and history name a case. */
  readonly caseRef: string;
  readonly dataset: CorpusDataset;
  readonly candidate: string;
  readonly context: readonly ContextMessage[];
  readonly category: string;
  readonly expectedSeverity: Severity;
  readonly expectedBlock: boolean;
  readonly doubtful: boolean;
  readonly notes: string | null;
  readonly secondAnnotation: string | null;
  /**
   * Language of the message, once the multilingual moderator lands (ISO 639-1, e.g. `es`, `pt`).
   * The service does not send it yet; the screens show it only when present.
   */
  readonly language: string | null;
}

export interface CorpusPage {
  readonly items: readonly CorpusCase[];
  readonly page: number;
  readonly size: number;
  readonly total: number;
  readonly corpusVersion: number;
}

export interface CorpusCategory {
  readonly category: string;
  readonly severity: Severity;
  /** Protected categories (threats, coercion, hate) can never go below MEDIUM. */
  readonly isProtected: boolean;
  readonly calibrationCases: number;
  readonly goldenCases: number;
}

export interface CaseSuggestion {
  readonly id: string;
  readonly caseRef: string;
  readonly dataset: CorpusDataset;
  readonly category: string;
  readonly snippet: string;
}

export interface CorpusSuggestions {
  readonly cases: readonly CaseSuggestion[];
  readonly categories: readonly string[];
}

export interface CorpusFilter {
  readonly dataset: CorpusDataset | null;
  readonly category: string | null;
  readonly severity: Severity | null;
}

/** What the admin writes to create or edit a case; severity and block follow the category. */
export interface CaseDraft {
  readonly candidate: string;
  readonly context: readonly ContextMessage[];
  readonly category: string;
  readonly doubtful: boolean;
  readonly notes: string;
  readonly reason: string;
}

export interface CorpusWrite {
  readonly corpusCase: CorpusCase;
  readonly corpusVersion: number;
}

export interface GoldenWrite extends CorpusWrite {
  readonly goldenVersion: number;
}

/** Score cut of a provider: from `media` it is MEDIUM, from `alta` it is HIGH. */
export interface Threshold {
  readonly media: number;
  readonly alta: number;
}

export interface PolicyVersion {
  readonly version: number;
  readonly policyHash: string;
  readonly goldenVersion: number;
  readonly parentVersion: number | null;
  /** Severity of each corpus category when the version was saved. */
  readonly corpusPolicy: Readonly<Record<string, Severity>>;
  readonly thresholds: Readonly<Record<string, Threshold>>;
  readonly providerCategories: Readonly<Record<string, Readonly<Record<string, Severity>>>>;
  readonly categoryMap: Readonly<Record<string, string>>;
  readonly reason: string;
  readonly actor: string | null;
  readonly createdAt: string;
}

export interface PolicyVersions {
  /** `null` while the `application.yml` policy rules (nothing activated yet). */
  readonly activeVersion: number | null;
  readonly items: readonly PolicyVersion[];
}

export type ActivationAction = 'ACTIVATE' | 'ROLLBACK';

export interface PolicyActivation {
  readonly id: number;
  readonly policyVersion: number;
  readonly previousVersion: number | null;
  readonly action: ActivationAction;
  readonly actor: string | null;
  readonly reason: string | null;
  readonly exceptionReason: string | null;
  readonly createdAt: string;
}

export interface ProviderResponses {
  readonly provider: string;
  readonly model: string;
  readonly stored: number;
  readonly missingCalls: number;
  readonly missingCalibration: number;
  readonly missingGolden: number;
  readonly oldestResponseAt: string | null;
  readonly callsPerMinute: number | null;
  readonly estimatedMinutes: number | null;
  readonly running: boolean;
  /** `RATE_LIMITED`, `PROVIDER_DOWN` or another reason the last run stopped. */
  readonly stoppedReason: string | null;
}

export interface CalibrationTally {
  readonly blocked: number;
  readonly blocking: number;
  readonly falsePositives: number;
}

export interface ProviderCalibration {
  readonly provider: string;
  readonly decidesBy: 'CATEGORY' | 'SCORE';
  readonly thresholds: Threshold;
  readonly providerCategories: Readonly<Record<string, Severity>> | null;
  readonly tally: CalibrationTally;
  readonly matchesActive: boolean;
}

export type PolicyChangeKind = 'THRESHOLD' | 'PROVIDER_CATEGORY' | 'CORPUS_CATEGORY';

export interface PolicyChange {
  readonly kind: PolicyChangeKind;
  readonly key: string;
  readonly from: string | null;
  readonly to: string | null;
}

export interface ProviderExam {
  readonly provider: string;
  /** Whether this provider decides; only deciding providers count for the target. */
  readonly decides: boolean;
  readonly cases: number;
  readonly blocking: number;
  readonly blocked: number;
  readonly severityHits: number;
  readonly falsePositives: readonly string[];
  readonly missedBlocks: readonly string[];
}

export interface PolicyPreview {
  readonly version: number;
  readonly goldenVersion: number;
  readonly activeVersion: number | null;
  readonly diff: readonly PolicyChange[];
  readonly exams: readonly ProviderExam[];
  /** Every deciding provider blocks at least 90 % of what must be blocked, with no false positive. */
  readonly meetsTarget: boolean;
}

export interface GoldenChange {
  readonly caseRef: string;
  readonly kind: string;
  readonly from: string | null;
  readonly to: string | null;
}

export interface GoldenVersion {
  readonly version: number;
  readonly labelsHash: string;
  readonly parentVersion: number | null;
  readonly caseCount: number;
  readonly reason: string | null;
  readonly actor: string | null;
  readonly createdAt: string | null;
  readonly changes: readonly GoldenChange[];
}

/** `CLOSED` (called normally), `HALF_OPEN` (being retried) or `OPEN` (cut off), as reported. */
export type BreakerState = string;

export interface ModerationProvider {
  readonly provider: string;
  readonly model: string | null;
  readonly position: number | null;
  /** The provider whose verdict counts; the others back it up. */
  readonly deciding: boolean;
  readonly registered: boolean;
  readonly breaker: BreakerState | null;
  readonly timeoutMs: number | null;
}

export interface ModerationRouting {
  /** `PRIORITY` (the first decides, the rest back it up) or `ROUND_ROBIN` (they take turns). */
  readonly routingMode: string;
  readonly providers: readonly ModerationProvider[];
}

/** What a new policy version is made of, before its reason. */
export interface PolicyDraft {
  readonly thresholds: Readonly<Record<string, Threshold>>;
  readonly providerCategories: Readonly<Record<string, Readonly<Record<string, Severity>>>>;
  readonly categoryMap: Readonly<Record<string, string>>;
  readonly reason: string;
}

export interface ActivationRequest {
  readonly version: number;
  readonly expectedActiveVersion: number | null;
  readonly reason: string;
  readonly exceptionReason: string | null;
}

// ---------------------------------------------------------------------------------------------
// Wire contract (snake_case), exactly as llm-service sends it.

export interface WireContextMessage {
  readonly position: number;
  readonly sender_id: string;
  readonly text: string;
}

export interface WireCorpusCase {
  readonly id: string;
  readonly case_ref: string;
  readonly dataset: string;
  readonly candidate: string;
  readonly context?: readonly WireContextMessage[] | null;
  readonly category: string;
  readonly expected_severity: string;
  readonly expected_block: boolean;
  readonly doubtful?: boolean;
  readonly notes?: string | null;
  readonly second_annotation?: string | null;
  readonly language?: string | null;
}

export interface WireCorpusPage {
  readonly items: readonly WireCorpusCase[];
  readonly page: number;
  readonly size: number;
  readonly total: number;
  readonly corpus_version: number;
}

export interface WireCategories {
  readonly items: readonly {
    readonly category: string;
    readonly severity: string;
    readonly protected: boolean;
    readonly calibration_cases: number;
    readonly golden_cases: number;
  }[];
}

export interface WireSuggestions {
  readonly cases: readonly {
    readonly id: string;
    readonly case_ref: string;
    readonly dataset: string;
    readonly category: string;
    readonly snippet: string;
  }[];
  readonly categories: readonly string[];
}

export interface WireCorpusWrite {
  readonly case: WireCorpusCase;
  readonly corpus_version: number;
  readonly golden_version?: number;
}

export interface WirePolicyVersion {
  readonly version: number;
  readonly policy_hash: string;
  readonly golden_version: number;
  readonly parent_version?: number | null;
  readonly corpus_policy?: Readonly<Record<string, string>> | null;
  readonly thresholds?: Readonly<Record<string, Threshold>> | null;
  readonly provider_categories?: Readonly<Record<string, Readonly<Record<string, string>>>> | null;
  readonly category_map?: Readonly<Record<string, string>> | null;
  readonly reason: string;
  readonly actor?: string | null;
  readonly created_at: string;
}

export interface WirePolicyVersions {
  readonly active_version?: number | null;
  readonly items: readonly WirePolicyVersion[];
}

export interface WireActivation {
  readonly id: number;
  readonly policy_version: number;
  readonly previous_version?: number | null;
  readonly action: string;
  readonly actor?: string | null;
  readonly reason?: string | null;
  readonly exception_reason?: string | null;
  readonly created_at: string;
}

export interface WireResponses {
  readonly providers: readonly {
    readonly provider: string;
    readonly model: string;
    readonly stored: number;
    readonly missing_calls?: number;
    readonly missing_by_dataset?: Readonly<Record<string, number>> | null;
    readonly oldest_response_at?: string | null;
    readonly calls_per_minute?: number | null;
    readonly estimated_minutes?: number | null;
    readonly running?: boolean;
    readonly stopped_reason?: string | null;
  }[];
}

export interface WireCalibration {
  readonly providers: readonly {
    readonly provider: string;
    readonly decides_by: string;
    readonly thresholds: Threshold;
    readonly provider_categories?: Readonly<Record<string, string>> | null;
    readonly tally: {
      readonly blocked: number;
      readonly blocking: number;
      readonly false_positives: number;
    };
    readonly matches_active: boolean;
  }[];
}

export interface WirePreview {
  readonly version: number;
  readonly golden_version: number;
  readonly active_version?: number | null;
  readonly diff: readonly {
    readonly kind: string;
    readonly key: string;
    readonly from?: string | null;
    readonly to?: string | null;
  }[];
  readonly exams: readonly {
    readonly provider: string;
    readonly decides: boolean;
    readonly cases: number;
    readonly blocking: number;
    readonly blocked: number;
    readonly severity_hits: number;
    readonly false_positives?: readonly string[] | null;
    readonly missed_blocks?: readonly string[] | null;
  }[];
  readonly meets_target: boolean;
}

export interface WireGoldenVersions {
  readonly items: readonly {
    readonly version: number;
    readonly labels_hash: string;
    readonly parent_version?: number | null;
    readonly case_count: number;
    readonly reason?: string | null;
    readonly actor?: string | null;
    readonly created_at?: string | null;
    readonly changes?:
      | readonly {
          readonly case_ref: string;
          readonly kind: string;
          readonly from?: string | null;
          readonly to?: string | null;
        }[]
      | null;
  }[];
}

export interface WireRouting {
  readonly routing_mode: string;
  readonly providers: readonly {
    readonly provider: string;
    readonly model?: string | null;
    readonly position?: number | null;
    readonly deciding: boolean;
    readonly registered: boolean;
    readonly breaker?: string | null;
    readonly timeout_ms?: number | null;
  }[];
}

// ---------------------------------------------------------------------------------------------
// Mappers.

const SEVERITIES: readonly Severity[] = ['LOW', 'MEDIUM', 'HIGH'];

/**
 * @param value severity as the service sends it
 * @returns the severity, or `LOW` for an unknown value (never blocks by mistake in the UI)
 */
export function toSeverity(value: string | null | undefined): Severity {
  return SEVERITIES.includes(value as Severity) ? (value as Severity) : 'LOW';
}

function toPosition(value: number): ContextPosition {
  return CONTEXT_POSITIONS.includes(value as ContextPosition) ? (value as ContextPosition) : -1;
}

function severityMap(
  raw: Readonly<Record<string, string>> | null | undefined,
): Record<string, Severity> {
  const out: Record<string, Severity> = {};
  for (const [key, value] of Object.entries(raw ?? {})) out[key] = toSeverity(value);
  return out;
}

export function toCorpusCase(raw: WireCorpusCase): CorpusCase {
  return {
    id: raw.id,
    caseRef: raw.case_ref,
    dataset: raw.dataset === 'GOLDEN' ? 'GOLDEN' : 'CALIBRATION',
    candidate: raw.candidate,
    context: (raw.context ?? []).map(message => ({
      position: toPosition(message.position),
      senderId: message.sender_id,
      text: message.text,
    })),
    category: raw.category,
    expectedSeverity: toSeverity(raw.expected_severity),
    expectedBlock: raw.expected_block,
    doubtful: raw.doubtful ?? false,
    notes: raw.notes ?? null,
    secondAnnotation: raw.second_annotation ?? null,
    language: raw.language ?? null,
  };
}

export function toCorpusPage(raw: WireCorpusPage): CorpusPage {
  return {
    items: (raw.items ?? []).map(toCorpusCase),
    page: raw.page,
    size: raw.size,
    total: raw.total,
    corpusVersion: raw.corpus_version,
  };
}

export function toCategories(raw: WireCategories): CorpusCategory[] {
  return (raw.items ?? []).map(item => ({
    category: item.category,
    severity: toSeverity(item.severity),
    isProtected: item.protected,
    calibrationCases: item.calibration_cases,
    goldenCases: item.golden_cases,
  }));
}

export function toSuggestions(raw: WireSuggestions): CorpusSuggestions {
  return {
    cases: (raw.cases ?? []).map(item => ({
      id: item.id,
      caseRef: item.case_ref,
      dataset: item.dataset === 'GOLDEN' ? 'GOLDEN' : 'CALIBRATION',
      category: item.category,
      snippet: item.snippet,
    })),
    categories: raw.categories ?? [],
  };
}

export function toCorpusWrite(raw: WireCorpusWrite): CorpusWrite {
  return { corpusCase: toCorpusCase(raw.case), corpusVersion: raw.corpus_version };
}

export function toGoldenWrite(raw: WireCorpusWrite): GoldenWrite {
  return { ...toCorpusWrite(raw), goldenVersion: raw.golden_version ?? 0 };
}

export function toPolicyVersion(raw: WirePolicyVersion): PolicyVersion {
  const providerCategories: Record<string, Record<string, Severity>> = {};
  for (const [provider, map] of Object.entries(raw.provider_categories ?? {})) {
    providerCategories[provider] = severityMap(map);
  }
  return {
    version: raw.version,
    policyHash: raw.policy_hash,
    goldenVersion: raw.golden_version,
    parentVersion: raw.parent_version ?? null,
    corpusPolicy: severityMap(raw.corpus_policy),
    thresholds: { ...(raw.thresholds ?? {}) },
    providerCategories,
    categoryMap: { ...(raw.category_map ?? {}) },
    reason: raw.reason,
    actor: raw.actor ?? null,
    createdAt: raw.created_at,
  };
}

export function toPolicyVersions(raw: WirePolicyVersions): PolicyVersions {
  return {
    activeVersion: raw.active_version ?? null,
    items: (raw.items ?? []).map(toPolicyVersion),
  };
}

export function toActivation(raw: WireActivation): PolicyActivation {
  return {
    id: raw.id,
    policyVersion: raw.policy_version,
    previousVersion: raw.previous_version ?? null,
    action: raw.action === 'ROLLBACK' ? 'ROLLBACK' : 'ACTIVATE',
    actor: raw.actor ?? null,
    reason: raw.reason ?? null,
    exceptionReason: raw.exception_reason ?? null,
    createdAt: raw.created_at,
  };
}

export function toResponses(raw: WireResponses): ProviderResponses[] {
  return (raw.providers ?? []).map(item => ({
    provider: item.provider,
    model: item.model,
    stored: item.stored,
    missingCalls: item.missing_calls ?? 0,
    missingCalibration: item.missing_by_dataset?.['CALIBRATION'] ?? 0,
    missingGolden: item.missing_by_dataset?.['GOLDEN'] ?? 0,
    oldestResponseAt: item.oldest_response_at ?? null,
    callsPerMinute: item.calls_per_minute ?? null,
    estimatedMinutes: item.estimated_minutes ?? null,
    running: item.running ?? false,
    stoppedReason: item.stopped_reason ?? null,
  }));
}

export function toCalibration(raw: WireCalibration): ProviderCalibration[] {
  return (raw.providers ?? []).map(item => ({
    provider: item.provider,
    decidesBy: item.decides_by === 'CATEGORY' ? 'CATEGORY' : 'SCORE',
    thresholds: item.thresholds,
    providerCategories: item.provider_categories ? severityMap(item.provider_categories) : null,
    tally: {
      blocked: item.tally.blocked,
      blocking: item.tally.blocking,
      falsePositives: item.tally.false_positives,
    },
    matchesActive: item.matches_active,
  }));
}

export function toPreview(raw: WirePreview): PolicyPreview {
  return {
    version: raw.version,
    goldenVersion: raw.golden_version,
    activeVersion: raw.active_version ?? null,
    diff: (raw.diff ?? []).map(change => ({
      kind: change.kind as PolicyChangeKind,
      key: change.key,
      from: change.from ?? null,
      to: change.to ?? null,
    })),
    exams: (raw.exams ?? []).map(exam => ({
      provider: exam.provider,
      decides: exam.decides,
      cases: exam.cases,
      blocking: exam.blocking,
      blocked: exam.blocked,
      severityHits: exam.severity_hits,
      falsePositives: exam.false_positives ?? [],
      missedBlocks: exam.missed_blocks ?? [],
    })),
    meetsTarget: raw.meets_target,
  };
}

export function toGoldenVersions(raw: WireGoldenVersions): GoldenVersion[] {
  return (raw.items ?? []).map(item => ({
    version: item.version,
    labelsHash: item.labels_hash,
    parentVersion: item.parent_version ?? null,
    caseCount: item.case_count,
    reason: item.reason ?? null,
    actor: item.actor ?? null,
    createdAt: item.created_at ?? null,
    changes: (item.changes ?? []).map(change => ({
      caseRef: change.case_ref,
      kind: change.kind,
      from: change.from ?? null,
      to: change.to ?? null,
    })),
  }));
}

export function toRouting(raw: WireRouting): ModerationRouting {
  return {
    routingMode: raw.routing_mode,
    providers: (raw.providers ?? []).map(item => ({
      provider: item.provider,
      model: item.model ?? null,
      position: item.position ?? null,
      deciding: item.deciding,
      registered: item.registered,
      breaker: item.breaker ?? null,
      timeoutMs: item.timeout_ms ?? null,
    })),
  };
}

/**
 * @param draft what the admin wrote, with the category already picked
 * @param severity the category's severity: the service rejects any other one
 * @returns the body of `POST /corpus/cases` and `POST /golden/cases`
 */
export function toCaseRequest(draft: CaseDraft, severity: Severity): Record<string, unknown> {
  return {
    candidate: draft.candidate,
    context: draft.context.map(message => ({
      position: message.position,
      sender_id: message.senderId,
      text: message.text,
    })),
    category: draft.category,
    expected_severity: severity,
    // The service only accepts a block that matches the severity: everything but LOW blocks.
    expected_block: severity !== 'LOW',
    doubtful: draft.doubtful,
    notes: draft.notes.trim() || null,
    reason: draft.reason.trim(),
  };
}

/**
 * Body of `PATCH /corpus/cases/{id}`: only the fields that changed, plus the reason.
 *
 * @param before the case as it was loaded
 * @param draft what the admin left in the form
 * @param severity severity of the draft's category
 * @returns the patch, or `null` when nothing but the reason would be sent
 */
export function toCasePatch(
  before: CorpusCase,
  draft: CaseDraft,
  severity: Severity,
): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  if (draft.candidate !== before.candidate) patch['candidate'] = draft.candidate;
  if (!sameContext(before.context, draft.context)) {
    patch['context'] = draft.context.map(message => ({
      position: message.position,
      sender_id: message.senderId,
      text: message.text,
    }));
  }
  if (draft.category !== before.category) {
    patch['category'] = draft.category;
    patch['expected_severity'] = severity;
    patch['expected_block'] = severity !== 'LOW';
  }
  if (draft.doubtful !== before.doubtful) patch['doubtful'] = draft.doubtful;
  if (draft.notes.trim() !== (before.notes ?? '')) patch['notes'] = draft.notes.trim();
  if (Object.keys(patch).length === 0) return null;
  patch['reason'] = draft.reason.trim();
  return patch;
}

function sameContext(a: readonly ContextMessage[], b: readonly ContextMessage[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (message, i) =>
        message.position === b[i].position &&
        message.senderId === b[i].senderId &&
        message.text === b[i].text,
    )
  );
}

/**
 * @param draft thresholds, provider maps and category map of the new version
 * @returns the body of `POST /policy/versions`, keys kept as they are
 */
export function toVersionRequest(draft: PolicyDraft): Record<string, unknown> {
  return {
    thresholds: draft.thresholds,
    provider_categories: draft.providerCategories,
    category_map: draft.categoryMap,
    reason: draft.reason.trim(),
  };
}

export function toActivationRequest(request: ActivationRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    version: request.version,
    reason: request.reason.trim(),
  };
  if (request.expectedActiveVersion !== null) {
    body['expected_active_version'] = request.expectedActiveVersion;
  }
  const exception = request.exceptionReason?.trim();
  if (exception) body['exception_reason'] = exception;
  return body;
}
