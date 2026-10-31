import {
  commandForPlatform,
  TeacherGitAuthorization,
  TeacherGitAuthorizationSummary,
} from './teacher-git-authorization.models';

describe('commandForPlatform', () => {
  const base: TeacherGitAuthorization = {
    bootstrap_code: 'opaque',
    clone_url: 'server',
    exchange_url: 'server',
    expires_at: '2026-01-01T00:00:00Z',
    command: 'full powershell',
    bash_command: 'full bash',
    short_command: 'irm short',
    short_bash_command: 'curl short',
  };

  it('uses short commands when available', () => {
    expect(commandForPlatform(base, 'windows')).toBe('irm short');
    expect(commandForPlatform(base, 'bash')).toBe('curl short');
  });

  it('falls back to six-field commands when shorts are absent or blank', () => {
    const legacy = { ...base, short_command: ' ', short_bash_command: null };
    expect(commandForPlatform(legacy, 'windows')).toBe('full powershell');
    expect(commandForPlatform(legacy, 'bash')).toBe('full bash');
  });

  it('supports the legacy six-field payload, where the short keys do not exist at all', () => {
    const sixFields: TeacherGitAuthorization = {
      bootstrap_code: 'opaque',
      clone_url: 'server',
      exchange_url: 'server',
      expires_at: '2026-01-01T00:00:00Z',
      command: 'full powershell',
      bash_command: 'full bash',
    };
    expect(commandForPlatform(sixFields, 'windows')).toBe('full powershell');
    expect(commandForPlatform(sixFields, 'bash')).toBe('full bash');
    expect(commandForPlatform(sixFields, 'windows', false)).toBe('full powershell');
  });

  it('treats null and blank shorts as absent', () => {
    const nulls = { ...base, short_command: null, short_bash_command: null };
    expect(commandForPlatform(nulls, 'windows')).toBe('full powershell');
    expect(commandForPlatform(nulls, 'bash')).toBe('full bash');

    const blanks = { ...base, short_command: '\n\t ', short_bash_command: '' };
    expect(commandForPlatform(blanks, 'windows')).toBe('full powershell');
    expect(commandForPlatform(blanks, 'bash')).toBe('full bash');
  });

  it('can explicitly select the full command', () => {
    expect(commandForPlatform(base, 'windows', false)).toBe('full powershell');
    expect(commandForPlatform(base, 'bash', false)).toBe('full bash');
  });

  it('still returns the short command when the full script is missing', () => {
    const shortsOnly = { ...base, command: null, bash_command: '   ' };
    expect(commandForPlatform(shortsOnly, 'windows')).toBe('irm short');
    expect(commandForPlatform(shortsOnly, 'bash')).toBe('curl short');
    expect(commandForPlatform(shortsOnly, 'windows', false)).toBe('irm short');
    expect(commandForPlatform(shortsOnly, 'bash', false)).toBe('curl short');
  });

  it('returns the server command verbatim, without trimming it', () => {
    const padded = { ...base, short_command: '  irm short  ' };
    expect(commandForPlatform(padded, 'windows')).toBe('  irm short  ');
  });

  it('never crosses platforms', () => {
    const bashOnly = { ...base, command: null, short_command: null };
    expect(commandForPlatform(bashOnly, 'windows')).toBeNull();
    expect(commandForPlatform(bashOnly, 'bash')).toBe('curl short');

    const windowsOnly = { ...base, bash_command: null, short_bash_command: undefined };
    expect(commandForPlatform(windowsOnly, 'bash')).toBeNull();
    expect(commandForPlatform(windowsOnly, 'windows')).toBe('irm short');
  });

  it('returns null when the server published no usable command', () => {
    const empty: TeacherGitAuthorization = {
      bootstrap_code: 'opaque',
      clone_url: 'server',
      exchange_url: 'server',
      expires_at: '2026-01-01T00:00:00Z',
      command: null,
      bash_command: null,
    };
    expect(commandForPlatform(empty, 'windows')).toBeNull();
    expect(commandForPlatform(empty, 'bash')).toBeNull();
    expect(commandForPlatform(empty, 'windows', false)).toBeNull();
    expect(commandForPlatform(empty, 'bash', false)).toBeNull();
  });
});

describe('TeacherGitAuthorizationSummary', () => {
  it('accepts nullable usage and revocation timestamps', () => {
    const usable: TeacherGitAuthorizationSummary = {
      authorization_id: 'a1',
      device_label: 'Notebook',
      created_at: '2026-01-01T00:00:00Z',
      last_used_at: null,
      expires_at: '2026-01-02T00:00:00Z',
      revoked_at: null,
    };
    const revoked: TeacherGitAuthorizationSummary = {
      ...usable,
      last_used_at: '2026-01-01T12:00:00Z',
      revoked_at: '2026-01-01T13:00:00Z',
    };

    expect(usable.last_used_at).toBeNull();
    expect(revoked.revoked_at).toBe('2026-01-01T13:00:00Z');
  });
});
