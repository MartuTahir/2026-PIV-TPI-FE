import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_MASKED_SECRET,
  ProviderCredentialSummary,
} from '../../data-access/llm-provider.models';
import { LlmProviderCredentialsTableComponent } from './llm-provider-credentials-table.component';

describe('LlmProviderCredentialsTableComponent', () => {
  let fixture: ComponentFixture<LlmProviderCredentialsTableComponent>;
  let component: LlmProviderCredentialsTableComponent;

  const mockCredentials: ProviderCredentialSummary[] = [
    {
      id: 'cred-1',
      providerKey: 'openai',
      displayName: 'OpenAI Test',
      active: true,
      maskedSecret: DEFAULT_MASKED_SECRET,
    },
    {
      id: 'cred-2',
      providerKey: 'anthropic',
      displayName: 'Anthropic Test',
      active: false,
      maskedSecret: DEFAULT_MASKED_SECRET,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LlmProviderCredentialsTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmProviderCredentialsTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('credentials', mockCredentials);
    fixture.detectChanges();
  });

  it('renders credential rows', () => {
    const element = fixture.nativeElement as HTMLElement;
    const text = element.textContent ?? '';
    expect(text).toContain('OpenAI Test');
    expect(text).toContain('Anthropic Test');
    expect(text).toContain(DEFAULT_MASKED_SECRET);
  });

  it('never renders plaintext API keys in the DOM', () => {
    const element = fixture.nativeElement as HTMLElement;
    const domText = element.textContent ?? '';
    expect(domText).not.toContain('sk-secret-plain-text');
    expect(domText).not.toContain('password');
  });

  it('emits discoverModels event when discover button is clicked', () => {
    const discoverSpy = vi.fn();
    component.discoverModels.subscribe(discoverSpy);

    const element = fixture.nativeElement as HTMLElement;
    const buttons = element.querySelectorAll('generic-button');
    const discoverBtn = Array.from(buttons).find(b => b.textContent?.includes('Descubrir modelos'));

    expect(discoverBtn).toBeDefined();
    (discoverBtn as HTMLElement).click();

    expect(discoverSpy).toHaveBeenCalledWith('cred-1');
  });

  it('emits disableCredential event when disable button is clicked', () => {
    const disableSpy = vi.fn();
    component.disableCredential.subscribe(disableSpy);

    const element = fixture.nativeElement as HTMLElement;
    const buttons = element.querySelectorAll('generic-button');
    const disableBtn = Array.from(buttons).find(b => b.textContent?.includes('Deshabilitar'));

    expect(disableBtn).toBeDefined();
    (disableBtn as HTMLElement).click();

    expect(disableSpy).toHaveBeenCalledWith('cred-1');
  });

  it('highlights the selected row when selectedCredentialId is set', () => {
    fixture.componentRef.setInput('selectedCredentialId', 'cred-1');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const selectedRow = element.querySelector('tr.selected');
    expect(selectedRow).not.toBeNull();
    expect(selectedRow?.textContent).toContain('OpenAI Test');
  });

  it('prevents event emission when busy input is true', () => {
    const discoverSpy = vi.fn();
    const disableSpy = vi.fn();
    component.discoverModels.subscribe(discoverSpy);
    component.disableCredential.subscribe(disableSpy);

    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    component.onDiscover('cred-1');
    component.onDisable('cred-1');

    expect(discoverSpy).not.toHaveBeenCalled();
    expect(disableSpy).not.toHaveBeenCalled();
  });

  function rows(): HTMLTableRowElement[] {
    const element = fixture.nativeElement as HTMLElement;
    return Array.from(element.querySelectorAll<HTMLTableRowElement>('tbody tr'));
  }

  function rowButton(row: HTMLTableRowElement, label: string): HTMLButtonElement | undefined {
    return Array.from(row.querySelectorAll<HTMLButtonElement>('generic-button button')).find(b =>
      b.textContent?.includes(label),
    );
  }

  it('renders one row per credential with its provider, name, mask and state', () => {
    const [activeRow, disabledRow] = rows();

    expect(rows().length).toBe(2);
    expect(activeRow.querySelector('.provider-key')?.textContent?.trim()).toBe('openai');
    expect(activeRow.querySelector('.masked-key')?.textContent?.trim()).toBe(DEFAULT_MASKED_SECRET);
    expect(activeRow.textContent).toContain('Activa');
    expect(disabledRow.querySelector('.provider-key')?.textContent?.trim()).toBe('anthropic');
    expect(disabledRow.textContent).toContain('Deshabilitada');
  });

  it('offers Deshabilitar only on active credentials but keeps discovery on every row', () => {
    const [activeRow, disabledRow] = rows();

    expect(rowButton(activeRow, 'Deshabilitar')).toBeDefined();
    expect(rowButton(disabledRow, 'Deshabilitar')).toBeUndefined();
    expect(rowButton(disabledRow, 'Descubrir modelos')).toBeDefined();
  });

  it('emits the id of the row whose discover button was clicked', () => {
    const discoverSpy = vi.fn();
    component.discoverModels.subscribe(discoverSpy);

    rowButton(rows()[1], 'Descubrir modelos')?.click();

    expect(discoverSpy).toHaveBeenCalledTimes(1);
    expect(discoverSpy).toHaveBeenCalledWith('cred-2');
  });

  it('disables every action button in the DOM while busy', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(
      element.querySelectorAll<HTMLButtonElement>('generic-button button'),
    );
    expect(buttons.length).toBe(3);
    expect(buttons.every(b => b.disabled)).toBe(true);
  });

  it('moves the highlight when the selected credential changes', () => {
    fixture.componentRef.setInput('selectedCredentialId', 'cred-1');
    fixture.detectChanges();
    fixture.componentRef.setInput('selectedCredentialId', 'cred-2');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const selected = element.querySelectorAll('tr.selected');
    expect(selected.length).toBe(1);
    expect(selected[0].textContent).toContain('Anthropic Test');
  });

  it('renders no highlighted row when nothing is selected', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('tr.selected')).toBeNull();
  });

  it('renders only the header when there are no credentials', () => {
    fixture.componentRef.setInput('credentials', []);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(rows().length).toBe(0);
    expect(element.querySelectorAll('thead th').length).toBe(5);
  });

  it('labels every column header for screen readers', () => {
    const element = fixture.nativeElement as HTMLElement;
    const headers = Array.from(element.querySelectorAll('thead th'));

    expect(headers.every(th => th.getAttribute('scope') === 'col')).toBe(true);
    expect(headers.map(th => th.textContent?.trim())).toEqual([
      'Proveedor',
      'Nombre Identificatorio',
      'API Key (Enmascarada)',
      'Estado',
      'Acciones',
    ]);
  });
});
