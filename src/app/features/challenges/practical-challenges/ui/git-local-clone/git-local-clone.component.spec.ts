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
    expires_at: '2099-11-01T12:00:00Z',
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

    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn(() => false),
      configurable: true,
    });

    fixture.detectChanges();
  });

  function submitButton(): HTMLButtonElement | undefined {
    return (
      host.querySelector<HTMLButtonElement>('[data-testid="generate-form"] button') ?? undefined
    );
  }

  function copyButton(): HTMLButtonElement | undefined {
    return host.querySelector<HTMLButtonElement>('[data-testid="copy"] button') ?? undefined;
  }

  function submitForm(): void {
    host.querySelector('form')?.dispatchEvent(new Event('submit'));
  }

  it('asks for a device name and generates the trimmed label', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));

    expect(submitButton()?.disabled).toBe(true);

    fixture.componentInstance.setDeviceLabel('  Notebook  ');
    fixture.detectChanges();
    expect(submitButton()?.disabled).toBe(false);

    submitForm();
    expect(generated).toEqual(['Notebook']);
  });

  it('does not generate while the environment is not ready and explains why', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));
    fixture.componentInstance.setDeviceLabel('Notebook');
    fixture.componentRef.setInput('ready', false);
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.notReadyTitle'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.notReadyBody'));
    expect(submitButton()?.disabled).toBe(true);

    submitForm();
    expect(generated).toEqual([]);
  });

  it('does not generate without write permission and explains why', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));
    fixture.componentInstance.setDeviceLabel('Notebook');
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.noPermissionTitle'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.noPermissionBody'));
    expect(submitButton()?.disabled).toBe(true);

    submitForm();
    expect(generated).toEqual([]);
  });

  it('blocks repeated submits while the request is in flight', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));
    fixture.componentInstance.setDeviceLabel('Notebook');
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    expect(submitButton()?.disabled).toBe(true);
    submitForm();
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

  it('never shows a command from another platform and explains the empty case', () => {
    fixture.componentRef.setInput(
      'authorization',
      authorization({ short_command: null, command: null }),
    );
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="command"]')).toBeNull();
    expect(host.textContent).toContain(i18n.t('gitLocalClone.noCommand'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.noCommandBody'));

    fixture.componentInstance.setPlatform('bash');
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="command"]')?.textContent).toBe('short bash');
  });

  it('does not generate again when the platform or the format changes', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    fixture.componentInstance.setPlatform('bash');
    fixture.componentInstance.setTab('long');
    fixture.detectChanges();

    expect(generated).toEqual([]);
  });

  it('shows a labelled tab panel with the visible command', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    const panel = host.querySelector('[role="tabpanel"]');
    expect(panel?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(panel?.getAttribute('tabindex')).toBe('0');
    expect(panel?.textContent).toContain('short windows');
  });

  it('copies the visible command and confirms it in a live region', async () => {
    const copied: string[] = [];
    fixture.componentInstance.copied.subscribe(value => copied.push(value));
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    await fixture.componentInstance.copy();
    fixture.detectChanges();

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('short windows');
    expect(copied).toEqual(['short windows']);
    expect(copyButton()).toBeDefined();
    expect(host.querySelector('[data-testid="copy-status"]')?.getAttribute('role')).toBe('status');
    expect(host.querySelector('[data-testid="copy-status"]')?.textContent).toContain(
      i18n.t('gitLocalClone.copied'),
    );
  });

  it('copies through the manual path when the clipboard API is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    const copied: string[] = [];
    fixture.componentInstance.copied.subscribe(value => copied.push(value));
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    await fixture.componentInstance.copy();
    fixture.detectChanges();

    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(copied).toEqual(['short windows']);
    expect(host.textContent).toContain(i18n.t('gitLocalClone.copied'));
  });

  it('says so when neither clipboard path can copy the command', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    await fixture.componentInstance.copy();
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.copyError'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.copyErrorBody'));
  });

  it('shows the localized explanation of every part of the command', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.explanationTitle'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.parts.url'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.parts.transport'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.parts.pipe'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.parts.execute'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.parts.bootstrap'));
  });

  it('shows the active status and the localized expiry date', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.status.active'));
    expect(host.textContent).toContain('2099');
    expect(host.textContent).not.toContain('2099-11-01T12:00:00Z');
  });

  it('shows an expired status once the authorization is past its expiry', () => {
    fixture.componentRef.setInput(
      'authorization',
      authorization({ expires_at: '2000-01-01T00:00:00Z' }),
    );
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.status.expired'));
  });

  it('shows the failure and asks the host to retry', () => {
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    fixture.componentRef.setInput('error', 'No se pudo generar el comando.');
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudo generar el comando.');
    const retryButton = host.querySelector<HTMLButtonElement>('[data-testid="retry"] button');
    expect(retryButton).toBeDefined();
    retryButton?.click();

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('closes the drawer when the host asks it to', () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    fixture.componentInstance.onOpenChange(false);

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
