import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericCodeBlock, GenericDrawer } from '@2026-p4-fe/ui';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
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

  function visiblePanel(): HTMLElement | undefined {
    return [...host.querySelectorAll<HTMLElement>('[role="tabpanel"]')].find(
      panel => !panel.hidden,
    );
  }

  function visibleElement(selector: string): Element | null {
    return visiblePanel()?.querySelector(selector) ?? null;
  }

  function codeBlock(): GenericCodeBlock | null {
    const panel = visiblePanel();
    if (!panel) return null;
    const debugElement = fixture.debugElement
      .queryAll(By.directive(GenericCodeBlock))
      .find(element => panel.contains(element.nativeElement as Node));
    return (debugElement?.componentInstance as GenericCodeBlock | undefined) ?? null;
  }

  function commandText(): string | undefined {
    return visibleElement('[data-testid="command"] code')?.textContent?.trim() ?? undefined;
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

    expect(commandText()).toBe('short windows');

    fixture.componentInstance.setPlatform('bash');
    fixture.detectChanges();
    expect(commandText()).toBe('short bash');

    fixture.componentInstance.setTab('long');
    fixture.detectChanges();
    expect(commandText()).toBe('full bash');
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

    const panel = visiblePanel();
    expect(panel?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(panel?.getAttribute('tabindex')).toBe('0');
    expect(panel?.textContent).toContain('short windows');
  });

  it('renders one panel per tab so every aria-controls points at an existing tabpanel', () => {
    fixture.componentRef.setInput('authorization', authorization());
    fixture.detectChanges();

    const tabs = [...host.querySelectorAll<HTMLElement>('[role="tab"]')];
    const panels = [...host.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    expect(tabs).toHaveLength(2);
    expect(panels).toHaveLength(2);

    for (const tab of tabs) {
      const controls = tab.getAttribute('aria-controls');
      expect(controls).toBeTruthy();
      const panel = controls ? host.querySelector<HTMLElement>(`[id="${controls}"]`) : null;
      expect(panel?.getAttribute('role')).toBe('tabpanel');
      expect(panel?.getAttribute('aria-labelledby')).toBe(tab.id);
    }

    const active = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
    const inactive = tabs.find(tab => tab.getAttribute('aria-selected') === 'false');
    expect(active).toBeDefined();
    expect(inactive).toBeDefined();
    expect(
      host.querySelector<HTMLElement>(`[id="${active?.getAttribute('aria-controls')}"]`)?.hidden,
    ).toBe(false);
    expect(
      host.querySelector<HTMLElement>(`[id="${inactive?.getAttribute('aria-controls')}"]`)?.hidden,
    ).toBe(true);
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
    expect(visibleElement('[data-testid="fallback-note"]')?.textContent).toContain(
      i18n.t('gitLocalClone.fallbackNote'),
    );

    fixture.componentInstance.setTab('long');
    fixture.detectChanges();
    expect(visibleElement('[data-testid="fallback-note"]')).toBeNull();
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
    fixture.componentInstance.setTab('long');
    fixture.detectChanges();

    fixture.componentRef.setInput('contextKey', 'org-b:challenge-1:user-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.deviceLabel()).toBe('');
    expect(fixture.componentInstance.platform()).toBe('windows');
    expect(fixture.componentInstance.tab()).toBe('short');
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
