import { sha256Hex } from '../../auto-grading/data-access/dry-run/sha256-hex';
import { isValidAuthoringPath } from '../../data-access/authoring-file-templates';

/** File operation published by an authoring proposal. */
export type AuthoringFileChangeKind = 'CREATE' | 'MODIFY' | 'DELETE';

/**
 * One file change of a proposal, narrowed to the fields the editor needs to
 * validate and apply it. A production proposal operation satisfies this shape.
 */
export interface AuthoringFileChange {
  readonly path: string;
  readonly operation: AuthoringFileChangeKind;
  readonly beforeSha256: string | null;
  readonly afterContent: string | null;
}

/** Draft file as the editor keeps it locally. */
export interface AuthoringDraftFile {
  readonly path: string;
  readonly content: string;
}

/** Why a selection or a decision response cannot be applied. */
export type AuthoringAcceptanceFailureCode =
  | 'empty-selection'
  | 'duplicate-path'
  | 'unknown-path'
  | 'unsafe-path'
  | 'path-conflict'
  | 'missing-file'
  | 'hash-mismatch'
  | 'invalid-change'
  | 'unexpected-path'
  | 'mismatched-change';

/** One reason that blocks an acceptance, tied to the path that caused it. */
export interface AuthoringAcceptanceFailure {
  readonly code: AuthoringAcceptanceFailureCode;
  readonly path?: string;
}

/** Result of validating a selection against the current draft. */
export type AuthoringAcceptanceValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly failures: readonly AuthoringAcceptanceFailure[] };

/** Context that must still be current when an asynchronous decision resolves. */
export interface AuthoringContextSnapshot {
  readonly challengeId: string;
  readonly operationId: string | null;
  readonly proposalId: string | null;
  readonly userId: string | null;
  readonly editorGeneration: number;
}

/** Proposal as returned by the accept decision. */
export interface AcceptedProposalResponse {
  readonly challengeId: string;
  readonly operationId: string;
  readonly proposalId: string;
  readonly status: string;
  readonly operations: readonly AuthoringFileChange[];
}

/** Everything needed to apply an accept decision safely. */
export interface AcceptDecisionExpectation {
  readonly challengeId: string;
  readonly operationId: string;
  readonly proposalId: string;
  readonly selectedPaths: readonly string[];
  readonly proposalChanges: readonly AuthoringFileChange[];
  readonly draftFiles: readonly AuthoringDraftFile[];
  readonly requestedContext: AuthoringContextSnapshot;
  readonly currentContext: AuthoringContextSnapshot;
}

/** Outcome of applying an accept decision to the local draft. */
export type AcceptDecisionResult =
  | {
      readonly kind: 'applied';
      readonly files: readonly AuthoringDraftFile[];
      readonly appliedPaths: readonly string[];
    }
  | { readonly kind: 'context-changed' }
  | { readonly kind: 'invalid'; readonly failures: readonly AuthoringAcceptanceFailure[] };

const SHA256 = /^[a-f0-9]{64}$/;

/**
 * Compares two repository paths the way the editor's own creation flow does:
 * case-insensitively, including the folder-prefix cases. It only folds case for
 * the comparison; the paths sent to the backend and written to the draft keep
 * their original bytes.
 * @param left repository relative path
 * @param right repository relative path
 * @returns whether the two paths would collide in the draft
 */
const pathsCollide = (left: string, right: string): boolean => {
  const foldedLeft = left.toLowerCase();
  const foldedRight = right.toLowerCase();
  return (
    foldedLeft === foldedRight ||
    foldedLeft.startsWith(`${foldedRight}/`) ||
    foldedRight.startsWith(`${foldedLeft}/`)
  );
};

/** @returns whether two authoring contexts identify the same challenge, attempt and editor. */
export const sameAuthoringContext = (
  left: AuthoringContextSnapshot,
  right: AuthoringContextSnapshot,
): boolean =>
  left.challengeId === right.challengeId &&
  left.operationId === right.operationId &&
  left.proposalId === right.proposalId &&
  left.userId === right.userId &&
  left.editorGeneration === right.editorGeneration;

/**
 * Validates a non-empty selection against the draft exactly as it is now. Every
 * change is checked before any file is touched: a single failure leaves the
 * editor untouched.
 * @param changes proposal operations
 * @param selectedPaths paths the professor chose to accept
 * @param draftFiles current local draft
 * @returns whether the whole selection can be applied, or every reason it cannot
 */
export async function validateAuthoringAcceptance(
  changes: readonly AuthoringFileChange[],
  selectedPaths: readonly string[],
  draftFiles: readonly AuthoringDraftFile[],
): Promise<AuthoringAcceptanceValidation> {
  const failures: AuthoringAcceptanceFailure[] = [];
  if (selectedPaths.length === 0) failures.push({ code: 'empty-selection' });

  const changesByPath = new Map<string, AuthoringFileChange>();
  const changeCounts = new Map<string, number>();
  for (const change of changes) {
    changesByPath.set(change.path, change);
    changeCounts.set(change.path, (changeCounts.get(change.path) ?? 0) + 1);
  }
  const draftByPath = new Map(draftFiles.map(file => [file.path, file]));
  const seen = new Set<string>();
  const uniquePaths: string[] = [];
  for (const path of selectedPaths) {
    if (seen.has(path)) failures.push({ code: 'duplicate-path', path });
    else {
      seen.add(path);
      uniquePaths.push(path);
    }
  }

  for (const path of uniquePaths) {
    const change = changesByPath.get(path);
    if (!change) {
      failures.push({ code: 'unknown-path', path });
      continue;
    }
    if (!isValidAuthoringPath(path)) {
      failures.push({ code: 'unsafe-path', path });
      continue;
    }
    if ((changeCounts.get(path) ?? 0) > 1) {
      failures.push({ code: 'duplicate-path', path });
      continue;
    }
    withChangeFailure(change, draftByPath, failures);
    if (change.operation === 'CREATE') {
      const collision = draftFiles.find(file => pathsCollide(file.path, path));
      if (collision) failures.push({ code: 'path-conflict', path });
    }
  }

  await withHashes(uniquePaths, changesByPath, draftByPath, failures);
  for (const path of uniquePaths) {
    const change = changesByPath.get(path);
    if (change?.operation !== 'CREATE') continue;
    const collision = uniquePaths.find(other => other !== path && pathsCollide(other, path));
    if (collision) failures.push({ code: 'path-conflict', path });
  }

  return failures.length ? { ok: false, failures: dedupe(failures) } : { ok: true };
}

/**
 * Applies an ACCEPT response only when it still belongs to the same challenge,
 * operation, proposal, user and editor, returns a subset of the paths that were
 * sent and every returned change still matches the draft. Any doubt returns
 * `invalid` or `context-changed`, and the caller must not touch the draft.
 * @param response proposal returned by the decision
 * @param expectation identifiers, selection and current draft to check against
 * @returns the new draft files, or why nothing may be applied
 */
export async function applyAcceptedDecision(
  response: AcceptedProposalResponse,
  expectation: AcceptDecisionExpectation,
): Promise<AcceptDecisionResult> {
  if (!sameAuthoringContext(expectation.requestedContext, expectation.currentContext)) {
    return { kind: 'context-changed' };
  }

  const failures: AuthoringAcceptanceFailure[] = [];
  if (!responseMatchesExpectation(response, expectation)) {
    failures.push({ code: 'mismatched-change' });
  }

  const selected = new Set(expectation.selectedPaths);
  const proposalByPath = new Map(expectation.proposalChanges.map(change => [change.path, change]));
  const seen = new Set<string>();
  const responsePaths: string[] = [];
  if (response.operations.length === 0) failures.push({ code: 'empty-selection' });
  for (const operation of response.operations) {
    if (seen.has(operation.path)) {
      failures.push({ code: 'duplicate-path', path: operation.path });
      continue;
    }
    seen.add(operation.path);
    responsePaths.push(operation.path);
    if (!selected.has(operation.path)) {
      failures.push({ code: 'unexpected-path', path: operation.path });
      continue;
    }
    const proposed = proposalByPath.get(operation.path);
    if (!proposed || !sameChange(proposed, operation)) {
      failures.push({ code: 'mismatched-change', path: operation.path });
    }
  }

  const validation = await validateAuthoringAcceptance(
    response.operations,
    responsePaths,
    expectation.draftFiles,
  );
  if (!validation.ok) failures.push(...validation.failures);

  // ACCEPT may return a subset: the selected paths it omits were still reviewed, so a
  // change to one of them during the decision must block every local application.
  const selectionValidation = await validateAuthoringAcceptance(
    expectation.proposalChanges,
    expectation.selectedPaths,
    expectation.draftFiles,
  );
  if (!selectionValidation.ok) failures.push(...selectionValidation.failures);
  if (failures.length) return { kind: 'invalid', failures: dedupe(failures) };

  const byPath = new Map(response.operations.map(operation => [operation.path, operation]));
  const deleted = new Set(
    response.operations
      .filter(operation => operation.operation === 'DELETE')
      .map(operation => operation.path),
  );
  const files = expectation.draftFiles
    .filter(file => !deleted.has(file.path))
    .map(file => {
      const operation = byPath.get(file.path);
      return operation && operation.afterContent !== null
        ? { path: file.path, content: operation.afterContent }
        : file;
    });
  const known = new Set(files.map(file => file.path));
  for (const operation of response.operations) {
    if (operation.operation === 'CREATE' && !known.has(operation.path)) {
      files.push({ path: operation.path, content: operation.afterContent ?? '' });
      known.add(operation.path);
    }
  }
  return { kind: 'applied', files, appliedPaths: responsePaths };
}

/** @returns whether the response identifies the challenge, operation and proposal that were sent. */
function responseMatchesExpectation(
  response: AcceptedProposalResponse,
  expectation: AcceptDecisionExpectation,
): boolean {
  return (
    response.status === 'ACCEPTED' &&
    response.challengeId === expectation.challengeId &&
    response.operationId === expectation.operationId &&
    response.proposalId === expectation.proposalId
  );
}

/** Adds the shape checks that do not need the content hash. */
function withChangeFailure(
  change: AuthoringFileChange,
  draftByPath: ReadonlyMap<string, AuthoringDraftFile>,
  failures: AuthoringAcceptanceFailure[],
): void {
  const path = change.path;
  if (change.operation === 'CREATE') {
    if (change.beforeSha256 !== null || change.afterContent === null) {
      failures.push({ code: 'invalid-change', path });
    }
    return;
  }
  if (!draftByPath.has(path)) {
    failures.push({ code: 'missing-file', path });
    return;
  }
  if (
    !change.beforeSha256 ||
    !SHA256.test(change.beforeSha256) ||
    (change.operation === 'MODIFY' && change.afterContent === null) ||
    (change.operation === 'DELETE' && change.afterContent !== null)
  ) {
    failures.push({ code: 'invalid-change', path });
  }
}

/** Hashes only the changes whose content can be read; a hash mismatch is a failure. */
async function withHashes(
  paths: readonly string[],
  changesByPath: ReadonlyMap<string, AuthoringFileChange>,
  draftByPath: ReadonlyMap<string, AuthoringDraftFile>,
  failures: AuthoringAcceptanceFailure[],
): Promise<void> {
  await Promise.all(
    paths.map(async path => {
      const change = changesByPath.get(path);
      const draft = draftByPath.get(path);
      if (!change || !draft || change.operation === 'CREATE' || !change.beforeSha256) return;
      if (!SHA256.test(change.beforeSha256)) return;
      if ((await sha256Hex(draft.content)) !== change.beforeSha256) {
        failures.push({ code: 'hash-mismatch', path });
      }
    }),
  );
}

/** @returns whether the accepted operation is exactly the one the professor reviewed. */
function sameChange(left: AuthoringFileChange, right: AuthoringFileChange): boolean {
  return (
    left.path === right.path &&
    left.operation === right.operation &&
    left.beforeSha256 === right.beforeSha256 &&
    left.afterContent === right.afterContent
  );
}

/** Removes repeated failures so one cause is reported once. */
function dedupe(failures: readonly AuthoringAcceptanceFailure[]): AuthoringAcceptanceFailure[] {
  const seen = new Set<string>();
  return failures.filter(failure => {
    const key = `${failure.code}:${failure.path ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
