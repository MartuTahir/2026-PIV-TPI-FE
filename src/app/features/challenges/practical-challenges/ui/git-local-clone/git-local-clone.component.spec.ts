import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import type { TeacherGitAuthorization } from '../../data-access/teacher-git-authorization.models';

import { GitLocalCloneComponent } from './git-local-clone.component';

const i18n = spanishI18n();

function authorization(overrides: Partial<TeacherGitAuthorization> = {}): TeacherGitAuthorization {
  return {
    bootstrap_code: 'bootstrap-code',
    clone_url: 'https://git.example.test/repo.git',
    exchange_url: 'https://api.example.test/git/exchange',
    expires_at: '2026-11-01T12:00:00Z',
    command: 'full windows',
    bash_command: 'full bash',
    short_command: 'short windows',
    short_bash_command: 'short bash',
    ...overrides,
  };
}

describe('GitLocalCloneComponent', () => {
  let fixture: ComponentFixture<GitLocalCloneComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GitLocalCloneComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(GitLocalCloneComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('ready', true);
    fixture.componentRef.setInput('canWrite', true);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function submitButton(): HTMLButtonElement | undefined {
    return (
      host.querySelector<HTMLButtonElement>('[data-testid="generate-form"] button') ?? undefined
    );
  }

  it('asks for a device name and generates the trimmed label', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));

    expect(submitButton()?.disabled).toBe(true);

    fixture.componentInstance.setDeviceLabel('  Notebook  ');
    fixture.detectChanges();
    expect(submitButton()?.disabled).toBe(false);

    host.querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(generated).toEqual(['Notebook']);
  });

  it('explains why the command cannot be generated without write permission', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));
    fixture.componentInstance.setDeviceLabel('Notebook');
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.unavailableTitle'));
    expect(submitButton()?.disabled).toBe(true);

    host.querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(generated).toEqual([]);
  });

  it('renders the format tabs and the platform options translated', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    const tabs = host.querySelector('generic-tabs')?.textContent ?? '';
    expect(tabs).toContain(i18n.t('gitLocalClone.tabs.short'));
    expect(tabs).toContain(i18n.t('gitLocalClone.tabs.long'));
    expect(tabs).not.toContain('gitLocalClone.tabs');

    expect(host.querySelector('generic-select')?.textContent).toContain(
      i18n.t('gitLocalClone.bash'),
    );
  });

  it('shows the short command first and the full command on the long tab', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();
    const command = (): string | undefined =>
      host.querySelector('[data-testid="command"]')?.textContent ?? undefined;

    expect(command()).toBe('short windows');

    fixture.componentInstance.setPlatform('bash');
    fixture.detectChanges();
    expect(command()).toBe('short bash');

    fixture.componentInstance.setTab('long');
    fixture.detectChanges();
    expect(command()).toBe('full bash');
  });

  it('falls back to the full command when the short one is missing', () => {
    fixture.componentRef.setInput('authorization', authorization({ short_command: null }));
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="command"]')?.textContent).toBe('full windows');
  });

  it('explains when the platform has no command instead of showing an empty one', () => {
    fixture.componentRef.setInput(
      'authorization',
      authorization({ short_command: null, command: null }),
    );
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="command"]')).toBeNull();
    expect(host.textContent).toContain(i18n.t('gitLocalClone.noCommand'));
  });

  it('copies the visible command and confirms it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const copied: string[] = [];
    fixture.componentInstance.copied.subscribe(value => copied.push(value));
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    await fixture.componentInstance.copy();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith('short windows');
    expect(copied).toEqual(['short windows']);
    expect(host.querySelector('[data-testid="copy-status"]')?.textContent).toContain(
      i18n.t('gitLocalClone.copied'),
    );
  });

  it('says so when the clipboard refuses the command', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    await fixture.componentInstance.copy();
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.copyError'));
  });

  it('closes the drawer when the host asks it to', () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    fixture.componentInstance.onOpenChange(false);

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
