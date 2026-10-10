import { formatHistoryAuthor } from './parameter-history.view';

describe('formatHistoryAuthor', () => {
  it('should return Sistema with the SYSTEM label when there is no author', () => {
    expect(formatHistoryAuthor(null)).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
    expect(formatHistoryAuthor(undefined)).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
    expect(formatHistoryAuthor('')).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
  });

  it('should return Sistema and keep the original SYSTEM identifier', () => {
    expect(formatHistoryAuthor('SYSTEM')).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
  });

  it('should return Sistema and keep SYSTEM_SEED apart from SYSTEM', () => {
    expect(formatHistoryAuthor('SYSTEM_SEED')).toEqual({
      displayName: 'Sistema',
      tooltip: 'SYSTEM_SEED',
    });
  });

  it('should return Sistema for SYSTEM_ALIGN instead of showing it as a user', () => {
    expect(formatHistoryAuthor('SYSTEM_ALIGN')).toEqual({
      displayName: 'Sistema',
      tooltip: 'SYSTEM_ALIGN',
    });
  });

  it('should resolve user info from userMap when present', () => {
    const userMap = new Map([['u-123', { fullName: 'Luciano Paz', email: 'lpaz@example.com' }]]);
    expect(formatHistoryAuthor('u-123', userMap)).toEqual({
      displayName: 'Luciano Paz',
      email: 'lpaz@example.com',
      tooltip: 'u-123',
    });
  });

  it('should omit email if fullName is already the email', () => {
    const userMap = new Map([
      ['u-123', { fullName: 'lpaz@example.com', email: 'lpaz@example.com' }],
    ]);
    expect(formatHistoryAuthor('u-123', userMap)).toEqual({
      displayName: 'lpaz@example.com',
      email: undefined,
      tooltip: 'u-123',
    });
  });

  it('should fallback to changedBy when user is not found in map', () => {
    const userMap = new Map();
    expect(formatHistoryAuthor('unknown-uuid', userMap)).toEqual({
      displayName: 'unknown-uuid',
      tooltip: 'unknown-uuid',
    });
  });

  it('should show a loading label instead of the raw identifier while the directory loads', () => {
    expect(formatHistoryAuthor('u-123', new Map(), true)).toEqual({
      displayName: 'Cargando autor…',
      tooltip: 'u-123',
    });
  });

  it('should not wait for the directory to name system actions', () => {
    expect(formatHistoryAuthor('SYSTEM_SEED', new Map(), true)).toEqual({
      displayName: 'Sistema',
      tooltip: 'SYSTEM_SEED',
    });
  });
});
