/**
 * Endpoint of the read contracts registry (S8, HT01 #3522), under the API
 * Gateway private path of the Backoffice (`/api/backoffice/**`). In local dev
 * `proxy.conf.json` forwards that prefix straight to the Backoffice.
 */
export const READ_CONTRACTS_ENDPOINT = '/backoffice/reports/contracts';

/** How a source theme delivers its data to the Backoffice. */
export type ContractMechanism = 'KAFKA' | 'REST' | 'KAFKA_REST' | 'NONE';

/** Negotiation state of the read contract with a source theme. */
export type ContractStatus = 'PENDING' | 'IN_PROGRESS' | 'REQUEST_READY' | 'AGREED' | 'NO_CONTRACT';

/**
 * Data freshness of a theme, computed by the backend: `NO_EVENTS` when the
 * theme never published and `NOT_APPLICABLE` when it sends no data at all.
 */
export type FreshnessStatus = 'FRESH' | 'STALE' | 'NO_EVENTS' | 'NOT_APPLICABLE';

/**
 * One read contract joined with its live ingestion state, as returned by
 * `GET /reports/contracts` (backend: ReadContractResponseDto).
 */
export interface ReadContract {
  /** Source theme, e.g. "T03". */
  sourceTeam: string;
  /** Human readable name of the theme. */
  sourceName: string;
  /** Topic the events arrive on; `null` while it is not defined. */
  topic: string | null;
  mechanism: ContractMechanism;
  /** Agreed event types; empty while none is agreed. */
  eventTypes: string[];
  contractStatus: ContractStatus;
  /** Version of the agreed contract; `null` while nothing is agreed. */
  contractVersion: string | null;
  freshness: FreshnessStatus;
  /** ISO-8601 timestamp of the last event; `null` if none arrived yet. */
  lastEventAt: string | null;
  eventsProcessed: number;
  duplicatesDiscarded: number;
  deadLettered: number;
  /** Minutes since the last event; `null` if none arrived yet. */
  minutesSinceLastEvent: number | null;
  /** PAR-23 threshold in minutes; `null` if the theme has no ingestion row. */
  thresholdMinutes: number | null;
}
