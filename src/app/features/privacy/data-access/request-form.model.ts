import type {
  CreateRequestBody,
  PrivacyRequestType,
  RectificationItem,
  RequesterType,
  ResponseChannel,
  StrongConfirmation,
} from './privacy.models';

/** Days the institution has to answer, by type: 10 calendar days for access, else 5 business days. */
export const DEADLINE_BY_TYPE: Record<
  PrivacyRequestType,
  { days: number; kind: 'calendar' | 'business' }
> = {
  ACCESS: { days: 10, kind: 'calendar' },
  RECTIFICATION: { days: 5, kind: 'business' },
  UPDATE: { days: 5, kind: 'business' },
  ERASURE: { days: 5, kind: 'business' },
  OBJECTION: { days: 5, kind: 'business' },
  OBJECTION_LIFT: { days: 5, kind: 'business' },
  RESTRICTION: { days: 5, kind: 'business' },
};

/** Types the person can pick; lifting an objection is done from the switches, not from here. */
export const FORM_TYPES: readonly PrivacyRequestType[] = [
  'ACCESS',
  'RECTIFICATION',
  'UPDATE',
  'ERASURE',
  'OBJECTION',
  'RESTRICTION',
];

export interface RequestDraft {
  readonly type: PrivacyRequestType | '';
  readonly requesterType: RequesterType;
  readonly scopeDataKeys: readonly string[];
  readonly reason: string;
  /** Which field of the person to correct, as `<data_key>:<field_name>`. */
  readonly field: string;
  readonly newValue: string;
  /** Id of the uploaded proof; the resolver opens it with the privacy elevation. */
  readonly evidenceRef: string;
  /** Name of the file the person chose, to show it back. */
  readonly evidenceName: string;
  readonly responseChannel: ResponseChannel;
  /** The person confirmed the summary ("I understand what will happen"). */
  readonly acknowledged: boolean;
}

export const EMPTY_DRAFT: RequestDraft = {
  type: '',
  requesterType: 'SELF',
  scopeDataKeys: [],
  reason: '',
  field: '',
  newValue: '',
  evidenceRef: '',
  evidenceName: '',
  responseChannel: 'SCREEN',
  acknowledged: false,
};

/** Access always covers the whole record: the scope never applies to it. */
export function usesScope(type: PrivacyRequestType | ''): boolean {
  return type === 'ERASURE' || type === 'OBJECTION' || type === 'RESTRICTION';
}

/** The reason is mandatory for an erasure and an objection. */
export function needsReason(type: PrivacyRequestType | ''): boolean {
  return type === 'ERASURE' || type === 'OBJECTION';
}

/** A rectification or update needs the new value and the proof of it. */
export function needsValue(type: PrivacyRequestType | ''): boolean {
  return type === 'RECTIFICATION' || type === 'UPDATE';
}

/** Heirs may only ask for access. */
export function requesterAllowed(type: PrivacyRequestType | '', requester: RequesterType): boolean {
  return requester !== 'HEIR' || type === 'ACCESS';
}

export type DraftProblem =
  'type' | 'requester' | 'reason' | 'field' | 'newValue' | 'evidence' | 'acknowledged';

/** What still blocks sending the request, in the order the form shows it. */
export function draftProblems(draft: RequestDraft): DraftProblem[] {
  const problems: DraftProblem[] = [];
  if (!draft.type) problems.push('type');
  if (!requesterAllowed(draft.type, draft.requesterType)) problems.push('requester');
  if (needsReason(draft.type) && draft.reason.trim().length < 5) problems.push('reason');
  if (needsValue(draft.type) && draft.field === '') problems.push('field');
  if (needsValue(draft.type) && draft.newValue.trim().length === 0) problems.push('newValue');
  if (needsValue(draft.type) && draft.evidenceRef.trim().length === 0) problems.push('evidence');
  if (!draft.acknowledged) problems.push('acknowledged');
  return problems;
}

/** Fields of the person that can be corrected today: `users.identity`. */
export const RECTIFIABLE_FIELDS: readonly {
  readonly dataKey: string;
  readonly fieldName: string;
}[] = [
  { dataKey: 'users.identity', fieldName: 'first_names' },
  { dataKey: 'users.identity', fieldName: 'last_names' },
];

export function fieldId(field: { dataKey: string; fieldName: string }): string {
  return `${field.dataKey}:${field.fieldName}`;
}

function toItem(draft: RequestDraft): RectificationItem {
  const [dataKey, fieldName] = draft.field.split(':');
  return {
    dataKey,
    fieldName,
    newValue: draft.newValue.trim(),
    evidenceRef: draft.evidenceRef.trim(),
  };
}

/** The body of the request; the strong confirmation is added by the dialog. */
export function toCreateBody(
  draft: RequestDraft,
  confirmation: StrongConfirmation,
): CreateRequestBody {
  if (!draft.type) throw new Error('A request needs a type.');
  return {
    type: draft.type,
    requesterType: draft.requesterType,
    scopeDataKeys:
      usesScope(draft.type) && draft.scopeDataKeys.length > 0 ? draft.scopeDataKeys : undefined,
    reason: draft.reason.trim() || undefined,
    responseChannel: draft.responseChannel,
    items: needsValue(draft.type) ? [toItem(draft)] : undefined,
    confirmation,
  };
}
