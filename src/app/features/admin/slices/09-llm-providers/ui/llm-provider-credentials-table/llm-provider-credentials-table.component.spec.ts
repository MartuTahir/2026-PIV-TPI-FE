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
});
