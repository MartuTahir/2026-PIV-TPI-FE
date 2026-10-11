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

    const discoverBtn = rowButton(rows()[0], 'Descubrir modelos');

    expect(discoverBtn).toBeDefined();
    discoverBtn?.click();

    expect(discoverSpy).toHaveBeenCalledWith('cred-1');
  });

  it('emits disableCredential event when disable button is clicked', () => {
    const disableSpy = vi.fn();
    component.disableCredential.subscribe(disableSpy);

    const disableBtn = rowButton(rows()[0], 'Desactivar');

    expect(disableBtn).toBeDefined();
    disableBtn?.click();

    expect(disableSpy).toHaveBeenCalledWith('cred-1');
  });

  it('marks the selected row when selectedCredentialId is set', () => {
    fixture.componentRef.setInput('selectedCredentialId', 'cred-1');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const selectedRow = Array.from(element.querySelectorAll('tr')).find(row =>
      row.textContent?.includes('Seleccionada'),
    );
    expect(selectedRow).toBeDefined();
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

  /** Entry of the three-dots menu of a row; opens the menu the first time. */
  function rowButton(row: HTMLTableRowElement, label: string): HTMLButtonElement | undefined {
    const items = (): HTMLButtonElement[] =>
      Array.from(row.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    if (items().length === 0) {
      row.querySelector<HTMLButtonElement>('button.kebab')?.click();
      fixture.detectChanges();
    }
    return items().find(b => b.textContent?.includes(label));
  }

  it('renders one row per credential with its provider, name, mask and state', () => {
    const [activeRow, inactiveRow] = rows();

    expect(rows().length).toBe(2);
    expect(activeRow.querySelector('.cell-sub')?.textContent?.trim()).toBe('openai');
    expect(activeRow.querySelector('.masked-key')?.textContent?.trim()).toBe(DEFAULT_MASKED_SECRET);
    expect(activeRow.textContent).toContain('Activa');
    expect(inactiveRow.querySelector('.cell-sub')?.textContent?.trim()).toBe('anthropic');
    expect(inactiveRow.textContent).toContain('Inactiva');
  });

  it('offers Desactivar only on active credentials and discovery only while they are active', () => {
    const [activeRow, inactiveRow] = rows();

    expect(rowButton(activeRow, 'Desactivar')).toBeDefined();
    expect(rowButton(inactiveRow, 'Desactivar')).toBeUndefined();
    expect(rowButton(activeRow, 'Descubrir modelos')?.disabled).toBe(false);
    expect(rowButton(inactiveRow, 'Descubrir modelos')?.disabled).toBe(true);
  });

  it('emits the id of the row whose discover button was clicked', () => {
    const discoverSpy = vi.fn();
    component.discoverModels.subscribe(discoverSpy);

    rowButton(rows()[0], 'Descubrir modelos')?.click();

    expect(discoverSpy).toHaveBeenCalledTimes(1);
    expect(discoverSpy).toHaveBeenCalledWith('cred-1');
  });

  it('disables every action in the menus while busy', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    const actions = rows().flatMap(row => {
      row.querySelector<HTMLButtonElement>('button.kebab')?.click();
      fixture.detectChanges();
      return Array.from(row.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    });
    expect(actions.length).toBe(3);
    expect(actions.every(b => b.disabled)).toBe(true);
  });

  it('shows three dots with the name of the credential instead of text buttons', () => {
    const kebab = rows()[0].querySelector('button.kebab');

    expect(kebab?.getAttribute('aria-label')).toContain('Acciones de');
    expect(rows()[0].querySelector('generic-button')).toBeNull();
  });

  it('shows the models already discovered for each credential as chips', () => {
    fixture.componentRef.setInput('modelsByCredential', {
      'cred-1': [{ modelId: 'gpt-4o', displayName: 'GPT-4o' }],
    });
    fixture.detectChanges();

    const [activeRow, inactiveRow] = rows();
    expect(activeRow.textContent).toContain('GPT-4o');
    expect(inactiveRow.textContent).toContain('Sin descubrir');
  });

  it('shows an empty message when there are no credentials', () => {
    fixture.componentRef.setInput('credentials', []);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(rows().length).toBe(0);
    expect(element.querySelector('.empty')?.textContent).toContain('Todavía no hay credenciales');
  });

  it('labels every column header', () => {
    const element = fixture.nativeElement as HTMLElement;
    const headers = Array.from(element.querySelectorAll('thead th'));

    expect(headers.map(th => th.textContent?.trim())).toEqual([
      'Credencial',
      'Clave',
      'Estado',
      'Modelos',
      'Acciones',
    ]);
  });
});
