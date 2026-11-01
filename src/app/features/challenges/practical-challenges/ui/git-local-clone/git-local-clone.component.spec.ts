import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericCodeBlock, GenericDrawer } from '@2026-p4-fe/ui';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import { isDisclosureOpen } from '../../../../../testing/disclosure.testing';
import type { TeacherGitAuthorization } from '../../data-access/teacher-git-authorization.models';

import { GitLocalCloneComponent } from './git-local-clone.component';

const i18n = spanishI18n();

function authorization(overrides: Partial<TeacherGitAuthorization> = {}): TeacherGitAuthorization {
  return {
    bootstrapCode: 'bootstrap-code',
    cloneUrl: 'https://git.example.test/repo.git',
    exchangeUrl: 'https://api.example.test/git/exchange',
    expiresAt: '2099-11-01T12:00:00Z',
    command: 'full windows',
    bashCommand: 'full bash',
    shortCommand: 'short windows',
    shortBashCommand: 'short bash',
    folderSlug: 'server-folder',
    folderName: 'Server Folder',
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

  function commandText(): string | undefined {
    return host.querySelector('[data-testid="command"] code')?.textContent?.trim() ?? undefined;
  }

  function fullCommandText(): string | undefined {
    return (
      host.querySelector('[data-testid="full-command"] code')?.textContent?.trim() ?? undefined
    );
  }

  function fullCommandDisclosure(): HTMLElement | null {
    return host.querySelector<HTMLElement>('.full-command');
  }

  function codeBlock(): GenericCodeBlock | null {
    const element = host.querySelector('[data-testid="command"]');
    if (!element) return null;
    const debugElement = fixture.debugElement
      .queryAll(By.directive(GenericCodeBlock))
      .find(candidate => candidate.nativeElement === element);
    return (debugElement?.componentInstance as GenericCodeBlock | undefined) ?? null;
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

  it('shows only the relevant command fragment for each explanation point', () => {
    const fullCommand =
      'Set-StrictMode -Version Latest; if (-not (Get-Command git -ErrorAction SilentlyContinue)) { exit 1 }; git clone https://example.test/repo.git challenge-slug; git config credential.helper manager';
    fixture.componentRef.setInput('authorization', authorization({ command: fullCommand }));
    fixture.detectChanges();

    const dependencies = fixture.componentInstance.commandEvidence('dependencies');
    const clone = fixture.componentInstance.commandEvidence('clone');

    expect(dependencies).toContain('Get-Command git');
    expect(clone).toContain('git clone');
    expect(dependencies).not.toContain('git clone');
    expect(clone).not.toContain('git config');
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
    expect(i18n.t('gitLocalClone.noPermissionBody')).toContain('autorización Git');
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

  it('renders the two operating systems as the launch page segmented selector', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    const selector = host.querySelector('generic-segmented');
    expect(selector?.textContent).toContain(i18n.t('gitLocalClone.windows'));
    expect(selector?.textContent).toContain(i18n.t('gitLocalClone.bash'));
    expect(selector?.querySelectorAll('button')).toHaveLength(2);
    expect(host.querySelector('generic-select')).toBeNull();
    expect(host.querySelector('generic-tabs')).toBeNull();
  });

  it('shows the short command first and folds the full command, closed', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    expect(commandText()).toBe('short windows');
    expect(fullCommandText()).toBe('full windows');
    expect(isDisclosureOpen(fullCommandDisclosure())).toBe(false);
    expect(fullCommandDisclosure()?.textContent).toContain(
      i18n.t('gitLocalClone.fullCommand.title'),
    );

    fixture.componentInstance.setPlatform('bash');
    fixture.detectChanges();
    expect(commandText()).toBe('short bash');
    expect(fullCommandText()).toBe('full bash');
  });

  it('falls back to the full command when the short one is missing', () => {
    fixture.componentRef.setInput('authorization', authorization({ shortCommand: null }));
    fixture.detectChanges();

    expect(commandText()).toBe('full windows');
  });

  it('never shows a command from another platform and explains the empty case', () => {
    fixture.componentRef.setInput(
      'authorization',
      authorization({ shortCommand: null, command: null }),
    );
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="command"]')).toBeNull();
    expect(host.textContent).toContain(i18n.t('gitLocalClone.noCommand'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.noCommandBody'));

    fixture.componentInstance.setPlatform('bash');
    fixture.detectChanges();
    expect(commandText()).toBe('short bash');
  });

  it('does not generate again when the platform changes', () => {
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(label => generated.push(label));
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    fixture.componentInstance.setPlatform('bash');
    fixture.detectChanges();

    expect(generated).toEqual([]);
  });

  it('keeps one primary command block and no tab panels', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    expect(host.querySelectorAll('[role="tabpanel"]')).toHaveLength(0);
    expect(host.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(host.querySelector('[data-testid="command"]')?.textContent).toContain('short windows');
    expect(host.querySelector('[data-testid="command"] pre')?.getAttribute('tabindex')).toBe('0');
    expect(
      fullCommandDisclosure()?.contains(host.querySelector('[data-testid="full-command"]')),
    ).toBe(true);
    expect(isDisclosureOpen(fullCommandDisclosure())).toBe(false);
  });

  it('can be dismissed with Esc, the backdrop or the X while generating', () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    const drawer = fixture.debugElement.query(By.directive(GenericDrawer))?.componentInstance as
      GenericDrawer | undefined;
    expect(drawer?.dismissable()).toBe(true);

    drawer?.close();
    fixture.detectChanges();

    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('renders the command with the shared code block and its copy control', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    const block = codeBlock();
    expect(block).not.toBeNull();
    expect(block?.code()).toBe('short windows');
    expect(block?.language()).toBe('powershell');
    expect(block?.showCopyButton()).toBe(true);
  });

  it('copies the visible command through the shared code block', async () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    await codeBlock()?.copy();
    fixture.detectChanges();

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('short windows');
  });

  it('shows the localized step-by-step explanation of the command', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.explanationTitle'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.steps.copy'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.steps.terminal'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.steps.run'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.steps.authorize'));
    expect(host.querySelectorAll('.explanation-steps li')).toHaveLength(5);
  });

  it('names the folder only from the server fields, never from the clone URL', () => {
    fixture.componentRef.setInput(
      'authorization',
      authorization({
        cloneUrl: 'https://git.example.test/url-derived-name.git',
        folderSlug: 'server-folder',
        folderName: 'Server Folder',
      }),
    );
    fixture.detectChanges();

    const explanation = host.querySelector('.explanation-steps')?.textContent ?? '';
    expect(explanation).toContain('Server Folder (server-folder)');
    expect(explanation).not.toContain('url-derived-name');
    expect(host.textContent).not.toContain('https://git.example.test/url-derived-name.git');
  });

  it('omits the folder step when the server publishes no folder data', () => {
    fixture.componentRef.setInput(
      'authorization',
      authorization({
        cloneUrl: 'https://git.example.test/url-derived-name.git',
        folderSlug: null,
        folderName: null,
      }),
    );
    fixture.detectChanges();

    const explanation = host.querySelector('.explanation-steps')?.textContent ?? '';
    expect(explanation).not.toContain('url-derived-name');
    expect(host.querySelectorAll('.explanation-steps li')).toHaveLength(4);
  });

  it('shows the active status and the localized expiry date', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.status.active'));
    expect(host.textContent).toContain('2099');
    expect(host.textContent).not.toContain('2099-11-01T12:00:00Z');
  });

  it('marks the authorization expired while the drawer stays open', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      fixture = TestBed.createComponent(GitLocalCloneComponent);
      fixture.componentRef.setInput('open', true);
      fixture.componentRef.setInput('ready', true);
      fixture.componentRef.setInput('canWrite', true);
      fixture.componentRef.setInput(
        'authorization',
        authorization({ expiresAt: '2026-01-01T00:00:02Z' }),
      );
      fixture.detectChanges();
      host = fixture.nativeElement as HTMLElement;

      expect(host.textContent).toContain(i18n.t('gitLocalClone.status.active'));

      vi.setSystemTime(new Date('2026-01-01T00:00:03Z'));
      vi.advanceTimersByTime(1_000);
      fixture.detectChanges();

      expect(host.textContent).toContain(i18n.t('gitLocalClone.status.expired'));
      expect(host.querySelector('[data-testid="command"]')).toBeNull();
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('runs the expiry clock only while the drawer is open with an authorization', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      fixture = TestBed.createComponent(GitLocalCloneComponent);
      fixture.componentRef.setInput('open', false);
      fixture.componentRef.setInput('ready', true);
      fixture.componentRef.setInput('canWrite', true);
      fixture.componentRef.setInput(
        'authorization',
        authorization({ expiresAt: '2026-01-01T00:00:02Z' }),
      );
      fixture.detectChanges();
      host = fixture.nativeElement as HTMLElement;

      expect(vi.getTimerCount()).toBe(0);

      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      expect(host.textContent).toContain(i18n.t('gitLocalClone.status.active'));

      vi.advanceTimersByTime(3_000);
      fixture.detectChanges();
      expect(host.textContent).toContain(i18n.t('gitLocalClone.status.expired'));

      fixture.componentRef.setInput('open', false);
      fixture.detectChanges();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('shows an expired status and offers a new command instead of copying the old one', () => {
    const regenerate = vi.fn();
    fixture.componentInstance.regenerate.subscribe(regenerate);
    fixture.componentRef.setInput(
      'authorization',
      authorization({ expiresAt: '2000-01-01T00:00:00Z' }),
    );
    fixture.detectChanges();

    expect(host.textContent).toContain(i18n.t('gitLocalClone.status.expired'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.expiredTitle'));
    expect(host.textContent).toContain(i18n.t('gitLocalClone.expiredBody'));
    expect(host.querySelector('[data-testid="command"]')).toBeNull();
    expect(codeBlock()).toBeNull();

    const regenerateButton = host.querySelector<HTMLButtonElement>(
      '[data-testid="regenerate"] button',
    );
    expect(regenerateButton).toBeDefined();
    expect(regenerateButton?.textContent).toContain(i18n.t('gitLocalClone.regenerate'));
    regenerateButton?.click();

    expect(regenerate).toHaveBeenCalledTimes(1);
  });

  it('does not regenerate an expired command without write permission', () => {
    const regenerate = vi.fn();
    fixture.componentInstance.regenerate.subscribe(regenerate);
    fixture.componentRef.setInput('canWrite', false);
    fixture.componentRef.setInput(
      'authorization',
      authorization({ expiresAt: '2000-01-01T00:00:00Z' }),
    );
    fixture.detectChanges();

    const regenerateButton = host.querySelector<HTMLButtonElement>(
      '[data-testid="regenerate"] button',
    );
    expect(regenerateButton?.disabled).toBe(true);
    fixture.componentInstance.regenerateCommand();
    expect(regenerate).not.toHaveBeenCalled();
  });

  it('does not regenerate an expired command before the repository is ready', () => {
    const regenerate = vi.fn();
    fixture.componentInstance.regenerate.subscribe(regenerate);
    fixture.componentRef.setInput('ready', false);
    fixture.componentRef.setInput(
      'authorization',
      authorization({ expiresAt: '2000-01-01T00:00:00Z' }),
    );
    fixture.detectChanges();

    const regenerateButton = host.querySelector<HTMLButtonElement>(
      '[data-testid="regenerate"] button',
    );
    expect(regenerateButton?.disabled).toBe(true);
    fixture.componentInstance.regenerateCommand();
    expect(regenerate).not.toHaveBeenCalled();
  });

  it('explains the localized six-field fallback when the server published no short command', () => {
    fixture.componentRef.setInput(
      'authorization',
      authorization({ shortCommand: undefined, shortBashCommand: undefined }),
    );
    fixture.detectChanges();

    expect(commandText()).toBe('full windows');
    expect(host.querySelector('[data-testid="fallback-note"]')?.textContent).toContain(
      i18n.t('gitLocalClone.fallbackNote'),
    );
    expect(host.querySelector('[data-testid="full-command"]')).toBeNull();
    expect(host.querySelector('.explanation-steps')?.textContent).not.toContain('comando rápido');
  });

  it('does not show the fallback note when the server published the short command', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="fallback-note"]')).toBeNull();
  });

  it('limits the device label to 255 characters', () => {
    const input = host.querySelector<HTMLInputElement>('[data-testid="generate-form"] input');
    expect(input?.getAttribute('maxlength')).toBe('255');

    fixture.componentInstance.setDeviceLabel('a'.repeat(255));
    fixture.detectChanges();
    expect(submitButton()?.disabled).toBe(false);

    fixture.componentInstance.setDeviceLabel('a'.repeat(256));
    fixture.detectChanges();
    expect(submitButton()?.disabled).toBe(true);
  });

  it('starts clean when the organization, the challenge or the person changes', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.componentRef.setInput('contextKey', 'org-a:challenge-1:user-1');
    fixture.componentInstance.setDeviceLabel('Notebook');
    fixture.componentInstance.setPlatform('bash');
    fixture.detectChanges();

    fixture.componentRef.setInput('contextKey', 'org-b:challenge-1:user-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.deviceLabel()).toBe('');
    expect(fixture.componentInstance.platform()).toBe('windows');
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
