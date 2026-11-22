import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AGENT_TOOL_GROUP_IDS, AGENT_TOOLS } from '../../data-access/agent-tools.catalog';
import { AgentToolCatalogComponent } from './agent-tool-catalog.component';

const TOTAL = AGENT_TOOLS.length;
const DRAFTS = AGENT_TOOLS.filter(tool => tool.scope === 'agent.draft').length;
const READS = TOTAL - DRAFTS;

describe('AgentToolCatalogComponent', () => {
  let fixture: ComponentFixture<AgentToolCatalogComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AgentToolCatalogComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AgentToolCatalogComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const results = (): string => host.querySelector('.results')?.textContent?.trim() ?? '';
  const groupToggles = (): HTMLButtonElement[] =>
    Array.from(
      host.querySelectorAll<HTMLButtonElement>('.groups generic-disclosure button[aria-expanded]'),
    );
  const scopeButton = (label: string): HTMLButtonElement | undefined =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('generic-segmented button')).find(button =>
      button.textContent?.includes(label),
    );

  function search(text: string): void {
    const input = host.querySelector<HTMLInputElement>('generic-search-field input');
    if (!input) throw new Error('search field not found');
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('shows every tool in its group, all of them folded', () => {
    expect(results()).toBe(`${TOTAL} de ${TOTAL} herramientas`);
    expect(groupToggles()).toHaveLength(AGENT_TOOL_GROUP_IDS.length);
    expect(groupToggles().every(toggle => toggle.getAttribute('aria-expanded') === 'false')).toBe(
      true,
    );
  });

  it('counts the tools of each scope on the filter', () => {
    expect(scopeButton('Todas')?.textContent).toContain(String(TOTAL));
    expect(scopeButton('Lectura')?.textContent).toContain(String(READS));
    expect(scopeButton('Escritura')?.textContent).toContain(String(DRAFTS));
  });

  it('filters by scope and keeps the groups folded', () => {
    scopeButton('Escritura')?.click();
    fixture.detectChanges();
    expect(results()).toBe(`${DRAFTS} de ${TOTAL} herramientas`);
    expect(groupToggles().every(toggle => toggle.getAttribute('aria-expanded') === 'false')).toBe(
      true,
    );
  });

  it('opens the matching groups while there is text in the search', () => {
    search('pregunta');
    scopeButton('Escritura')?.click();
    fixture.detectChanges();
    expect(results()).toBe(`4 de ${TOTAL} herramientas`);
    expect(groupToggles().every(toggle => toggle.getAttribute('aria-expanded') === 'true')).toBe(
      true,
    );
    expect(host.textContent).toContain('create_items');

    search('');
    expect(groupToggles().every(toggle => toggle.getAttribute('aria-expanded') === 'false')).toBe(
      true,
    );
  });

  it('marks each tool with its readable scope badge', () => {
    search('get_rubric');
    const row = host.querySelector('.tool-list li');
    expect(row?.textContent).toContain('get_rubric');
    expect(row?.querySelector('generic-badge')?.textContent?.trim()).toBe('Lectura');
  });

  it('offers to clear the filters when nothing matches', () => {
    search('zzz');
    expect(results()).toBe(`0 de ${TOTAL} herramientas`);
    expect(host.textContent).toContain('Ninguna herramienta coincide.');
    const clear = Array.from(
      host.querySelectorAll<HTMLButtonElement>('generic-empty-state button'),
    ).find(button => button.textContent?.includes('Limpiar filtros'));
    clear?.click();
    fixture.detectChanges();
    expect(results()).toBe(`${TOTAL} de ${TOTAL} herramientas`);
  });

  it('lists what the agent can never do', () => {
    expect(host.textContent).toContain('Lo que el agente no puede hacer');
    expect(host.querySelectorAll('.cannot li')).toHaveLength(8);
    expect(host.textContent).toContain('solo ve resúmenes agregados');
    expect(host.textContent).toContain('Ve lo mismo que vos');
  });
});
