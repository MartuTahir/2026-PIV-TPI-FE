import {
  hasUsableStatement,
  httpStatus,
  isWellFormedIdentifier,
  resolveWorkspaceState,
  WorkspaceStateInput,
} from './attempt-workspace.state';

/**
 * Builds a fully valid workspace input, overridable per test.
 * @param overrides input fields to override
 * @returns the workspace input
 */
const validInput = (overrides: Partial<WorkspaceStateInput> = {}): WorkspaceStateInput => ({
  hasValidNotice: true,
  isDesktop: true,
  attemptLoading: false,
  challengeLoading: false,
  filesLoading: false,
  attemptStatus: undefined,
  challengeStatus: undefined,
  filesStatus: undefined,
  attemptPresent: true,
  challengePresent: true,
  filesPresent: true,
  statement: 'Implementá la función solicitada',
  modalityDefined: true,
  modalitySupported: true,
  languageDefined: true,
  challengeMatches: true,
  ...overrides,
});

describe('Attempt workspace state', () => {
  describe('isWellFormedIdentifier', () => {
    it('accepts a non-empty identifier without whitespace', () => {
      expect(isWellFormedIdentifier('intento-123')).toBe(true);
    });

    it('rejects missing, empty and whitespace identifiers', () => {
      expect(isWellFormedIdentifier(undefined)).toBe(false);
      expect(isWellFormedIdentifier(null)).toBe(false);
      expect(isWellFormedIdentifier('')).toBe(false);
      expect(isWellFormedIdentifier('   ')).toBe(false);
      expect(isWellFormedIdentifier('intento 123')).toBe(false);
    });
  });

  describe('hasUsableStatement', () => {
    it('requires a non-blank statement', () => {
      expect(hasUsableStatement('Consigna')).toBe(true);
      expect(hasUsableStatement('   ')).toBe(false);
      expect(hasUsableStatement('')).toBe(false);
      expect(hasUsableStatement(null)).toBe(false);
      expect(hasUsableStatement(undefined)).toBe(false);
    });
  });

  describe('httpStatus', () => {
    it('extracts a numeric status from an error-like value', () => {
      expect(httpStatus({ status: 404 })).toBe(404);
      expect(httpStatus({ status: 'oops' })).toBeUndefined();
      expect(httpStatus(undefined)).toBeUndefined();
      expect(httpStatus(null)).toBeUndefined();
    });
  });

  describe('resolveWorkspaceState', () => {
    it('reports an invalid notice when the opening identifiers are not valid', () => {
      expect(resolveWorkspaceState(validInput({ hasValidNotice: false }))).toBe('invalid-notice');
    });

    it('reports mobile before loading so no workspace is shown', () => {
      expect(resolveWorkspaceState(validInput({ isDesktop: false }))).toBe('mobile');
    });

    it('reports loading while either resource is loading', () => {
      expect(resolveWorkspaceState(validInput({ attemptLoading: true }))).toBe('loading');
      expect(resolveWorkspaceState(validInput({ challengeLoading: true }))).toBe('loading');
      expect(resolveWorkspaceState(validInput({ filesLoading: true }))).toBe('loading');
    });

    it('reports loading while the workspace files are not resolved yet', () => {
      expect(resolveWorkspaceState(validInput({ filesPresent: false }))).toBe('loading');
    });

    it('reports attempt-not-found on a 404 from the attempt resource', () => {
      expect(resolveWorkspaceState(validInput({ attemptStatus: 404, attemptPresent: false }))).toBe(
        'attempt-not-found',
      );
    });

    it('reports challenge-not-found on a 404 from the challenge resource', () => {
      expect(
        resolveWorkspaceState(validInput({ challengeStatus: 404, challengePresent: false })),
      ).toBe('challenge-not-found');
    });

    it('reports a transient error on any other failure', () => {
      expect(resolveWorkspaceState(validInput({ attemptStatus: 500 }))).toBe('error');
      expect(resolveWorkspaceState(validInput({ challengeStatus: 503 }))).toBe('error');
      expect(resolveWorkspaceState(validInput({ filesStatus: 500 }))).toBe('error');
    });

    it('treats a 404 on the workspace files as an empty project', () => {
      expect(resolveWorkspaceState(validInput({ filesStatus: 404, filesPresent: false }))).toBe(
        'ready',
      );
    });

    it('reports an inconsistent notice when the challenge does not match', () => {
      expect(resolveWorkspaceState(validInput({ challengeMatches: false }))).toBe('invalid-notice');
    });

    it('reports incomplete content when the statement or modality is missing', () => {
      expect(resolveWorkspaceState(validInput({ statement: '   ' }))).toBe('incomplete');
      expect(resolveWorkspaceState(validInput({ statement: null }))).toBe('incomplete');
      expect(resolveWorkspaceState(validInput({ modalityDefined: false }))).toBe('incomplete');
      expect(resolveWorkspaceState(validInput({ languageDefined: false }))).toBe('incomplete');
    });

    it('reports an unsupported modality when the workspace cannot host it', () => {
      expect(resolveWorkspaceState(validInput({ modalitySupported: false }))).toBe(
        'unsupported-modality',
      );
    });

    it('reports ready when every input is satisfied', () => {
      expect(resolveWorkspaceState(validInput())).toBe('ready');
    });
  });
});
