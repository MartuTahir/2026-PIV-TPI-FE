import {
  commandForPlatform,
  TeacherGitAuthorization,
} from './teacher-git-authorization.models';

describe('commandForPlatform', () => {
  const base: TeacherGitAuthorization = {
    bootstrap_code: 'opaque', clone_url: 'server', exchange_url: 'server', expires_at: '2026-01-01T00:00:00Z',
    command: 'full powershell', bash_command: 'full bash', short_command: 'irm short', short_bash_command: 'curl short',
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

  it('can explicitly select the full command', () => {
    expect(commandForPlatform(base, 'windows', false)).toBe('full powershell');
    expect(commandForPlatform(base, 'bash', false)).toBe('full bash');
  });
});
