import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LlmProvidersService } from '../../data-access/llm-providers.service';
import { LlmProvidersPageComponent } from './llm-providers-page.component';

describe('LlmProvidersPageComponent', () => {
  let fixture: ComponentFixture<LlmProvidersPageComponent>;
  let component: LlmProvidersPageComponent;
  let service: LlmProvidersService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LlmProvidersPageComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmProvidersPageComponent);
    component = fixture.componentInstance;
    service = TestBed.inject(LlmProvidersService);
    fixture.detectChanges();
  });

  it('renders installed providers in the select dropdown', () => {
    const element = fixture.nativeElement as HTMLElement;
    const options = element.querySelectorAll('select option');
    expect(options.length).toBeGreaterThanOrEqual(4);
  });

  it('renders existing credentials table', () => {
    const element = fixture.nativeElement as HTMLElement;
    const text = element.textContent ?? '';
    expect(text).toContain('OpenAI Production');
    expect(text).toContain('Anthropic Staging');
  });

  it('shows error callout when submitting invalid form', () => {
    component.form.setValue({
      providerKey: '',
      displayName: '',
      apiKey: '',
    });

    component.submit();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(component.errorMessage()).not.toBeNull();
    expect(element.textContent).toContain('Por favor complete todos los campos requeridos');
  });

  it('registers a new credential and never leaks plaintext secret to DOM', () => {
    const rawSecret = 'sk-super-secret-key-12345678';

    component.form.setValue({
      providerKey: 'google',
      displayName: 'Google Production API',
      apiKey: rawSecret,
    });

    component.submit();
    fixture.detectChanges();

    // Verify state in service
    const created = service.credentials().find(c => c.displayName === 'Google Production API');
    expect(created).toBeDefined();
    expect(created?.maskedSecret).toBe('sk-****5678');
    expect(component.successMessage()).toContain('Google Production API');

    // STRICT CHECK: Raw secret key must NEVER appear in the rendered DOM text
    const element = fixture.nativeElement as HTMLElement;
    const renderedText = element.textContent ?? '';
    expect(renderedText).not.toContain(rawSecret);
  });

  it('discovers models when triggered for a credential', () => {
    const cred = service.credentials()[0];
    component.onDiscoverModels(cred.id);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(component.discoveredModels().length).toBeGreaterThan(0);
    expect(element.textContent).toContain('Modelos Disponibles en el Proveedor');
    expect(element.textContent).toContain('GPT-4o (Omni)');
  });

  it('tests connectivity to a discovered model and displays test results', () => {
    const cred = service.credentials()[0];
    component.onDiscoverModels(cred.id);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const model = component.discoveredModels()[0];
    component.onTestModel(model);
    fixture.detectChanges();

    expect(component.testResult()).not.toBeNull();
    expect(component.testResult()?.status).toBe('OK');
    expect(element.textContent).toContain('ESTADO: OK');
  });

  it('disables a credential and shows confirmation banner', () => {
    const cred = service.credentials()[0];
    component.onDisableCredential(cred.id);
    fixture.detectChanges();

    expect(component.successMessage()).toContain('Credencial deshabilitada exitosamente');
    const updated = service.credentials().find(c => c.id === cred.id);
    expect(updated?.active).toBe(false);
  });
});
