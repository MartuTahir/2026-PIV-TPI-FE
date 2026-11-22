import { BreakpointObserver } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AgentConnectPanelComponent } from './agent-connect-panel.component';

const URL = 'https://mcp.example.test/mcp';

/** Answers every media query with `narrow` (the page width the spec simulates). */
function breakpoints(narrow: boolean): object {
  return { observe: () => of({ matches: narrow, breakpoints: {} }) };
}

function setUp(narrow = false): ComponentFixture<AgentConnectPanelComponent> {
  TestBed.configureTestingModule({
    imports: [AgentConnectPanelComponent],
    providers: [
      provideSpanishI18n(),
      { provide: BreakpointObserver, useValue: breakpoints(narrow) },
    ],
  });
  const fixture = TestBed.createComponent(AgentConnectPanelComponent);
  fixture.componentRef.setInput('serverUrl', URL);
  fixture.detectChanges();
  return fixture;
}

const codes = (host: HTMLElement): string[] =>
  Array.from(host.querySelectorAll('generic-code-block code')).map(code => code.textContent ?? '');

describe('AgentConnectPanelComponent', () => {
  describe('on a wide screen', () => {
    let fixture: ComponentFixture<AgentConnectPanelComponent>;
    let host: HTMLElement;

    beforeEach(() => {
      fixture = setUp();
      host = fixture.nativeElement as HTMLElement;
    });

    it('shows the five steps for Claude Code on Linux by default', () => {
      expect(host.querySelector('generic-title')?.textContent).toContain(
        'Pasos para Claude Code en Linux',
      );
      expect(host.querySelectorAll('.steps > li')).toHaveLength(5);
      expect(codes(host)).toContain('read -rs TPI_MCP_TOKEN && export TPI_MCP_TOKEN');
    });

    it('puts the server address inside the register step', () => {
      const register = host.querySelectorAll('.steps > li')[3];
      expect(register.textContent).toContain('Registrá el servidor');
      expect(register.querySelector('generic-code-block code')?.textContent).toBe(URL);
      expect(register.textContent).toContain('Dirección del servidor');
    });

    it('never shows a token in any snippet', () => {
      expect(codes(host).join('\n')).not.toContain('tpi_agent_');
    });

    it('starts every help section folded, "Probalo" included', () => {
      const toggles = Array.from(host.querySelectorAll('generic-disclosure button[aria-expanded]'));
      expect(toggles.map(toggle => toggle.textContent?.trim())).toEqual([
        'Probalo',
        'Cambiar o revocar el token',
        'Si algo falla',
      ]);
      expect(toggles.every(toggle => toggle.getAttribute('aria-expanded') === 'false')).toBe(true);
    });

    it('lists the clients in the sidebar, Gemini tagged as not tested', () => {
      const cards = host.querySelector('generic-option-cards');
      expect(cards?.textContent).toContain('Claude Code');
      expect(cards?.textContent).toContain('Codex CLI');
      expect(cards?.textContent).toContain('opencode');
      expect(cards?.textContent).toContain('Gemini CLI');
      expect(cards?.textContent).toContain('No probado');
      expect(host.querySelectorAll('generic-option-cards input[type="radio"]')).toHaveLength(4);
    });

    it('switches to PowerShell when Windows is picked and announces it', () => {
      const windows = Array.from(
        host.querySelectorAll<HTMLButtonElement>('generic-segmented button'),
      ).find(button => button.textContent?.trim() === 'Windows');
      windows?.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.os()).toBe('windows');
      expect(host.textContent).toContain('Los comandos son para PowerShell');
      expect(
        codes(host).some(code => code.includes('Read-Host "Pegá tu token" -AsSecureString')),
      ).toBe(true);
      expect(host.querySelector('[role="status"]')?.textContent).toBe(
        'Mostrando los pasos para Claude Code en Windows.',
      );
    });

    it('warns that Gemini CLI was not tested by the team', () => {
      const gemini = host.querySelector<HTMLInputElement>(
        'generic-option-cards input[value="gemini"]',
      );
      gemini?.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.client()).toBe('gemini');
      expect(host.textContent).toContain('No probado por el equipo');
      expect(codes(host).join('\n')).toContain('gemini mcp add --transport http');
    });

    it('shows the extra opencode entry and keeps the token for every terminal', () => {
      fixture.componentInstance.client.set('opencode');
      fixture.detectChanges();
      expect(host.textContent).toContain('Para no repetirlo en cada terminal');
      expect(codes(host).some(code => code.includes('"oauth": false'))).toBe(true);
    });

    it('asks the page to open the token dialog', () => {
      let asked = 0;
      fixture.componentInstance.createToken.subscribe(() => asked++);
      const create = Array.from(
        host.querySelectorAll<HTMLButtonElement>('.step-actions button'),
      ).find(button => button.textContent?.includes('Crear token'));
      create?.click();
      expect(asked).toBe(1);
    });
  });

  describe('copying an example', () => {
    const writeText = vi.fn((): Promise<void> => Promise.resolve());

    beforeEach(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    });

    afterEach(() => {
      writeText.mockClear();
    });

    it('copies the example request to the clipboard', async () => {
      const fixture = setUp();
      const host = fixture.nativeElement as HTMLElement;
      const copy = host.querySelector<HTMLButtonElement>('.prompts generic-copy-button button');
      expect(copy?.getAttribute('aria-label')).toBe('Copiar ejemplo');
      copy?.click();
      await fixture.whenStable();
      expect(writeText).toHaveBeenCalledWith(
        'Listá mis cohortes y decime cuáles están en borrador.',
      );
    });
  });

  describe('on a narrow screen', () => {
    it('moves the picker above the steps with short client names', () => {
      const fixture = setUp(true);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('aside.side')).toBeNull();
      expect(host.querySelector('generic-option-cards')).toBeNull();
      const labels = Array.from(host.querySelectorAll('.pick-client generic-segmented button')).map(
        button => button.textContent?.trim(),
      );
      expect(labels).toEqual(['Claude', 'Codex', 'opencode', 'Gemini']);
      // The step title keeps the full name.
      expect(host.querySelector('generic-title')?.textContent).toContain('Claude Code');
    });
  });
});
