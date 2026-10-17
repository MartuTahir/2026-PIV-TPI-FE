import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CourseSetup, ModelChoice } from '../../data-access/function-models.models';
import { LlmCourseSetupDrawerComponent } from './llm-course-setup-drawer.component';

const KEYS = [
  { id: 'k1', displayName: 'Groq personal' },
  { id: 'k2', displayName: 'Gemini personal' },
];

const choice = (
  credentialId: string,
  modelId: string,
  kind: ModelChoice['kind'],
  deploymentId: string | null,
): ModelChoice => ({
  ref: `${credentialId}|${modelId}`,
  credentialId,
  providerName: credentialId,
  modelId,
  kind,
  deploymentId,
  origin: 'course',
});

const MODELS: readonly ModelChoice[] = [
  choice('k1', 'openai/gpt-oss-120b', 'chat', 'd1'),
  choice('k1', 'nomic-embed-text', 'embedding', null),
  choice('k2', 'gemini-2.5-flash', 'chat', null),
];

describe('LlmCourseSetupDrawerComponent', () => {
  let fixture: ComponentFixture<LlmCourseSetupDrawerComponent>;
  let drawer: LlmCourseSetupDrawerComponent;
  let sent: CourseSetup[];

  function render(keys = KEYS): HTMLElement {
    TestBed.configureTestingModule({
      imports: [LlmCourseSetupDrawerComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(LlmCourseSetupDrawerComponent);
    drawer = fixture.componentInstance;
    fixture.componentRef.setInput('keys', keys);
    fixture.componentRef.setInput('models', MODELS);
    sent = [];
    drawer.submitted.subscribe(setup => sent.push(setup));
    fixture.detectChanges();
    return document.body;
  }

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

  afterEach(() => TestBed.resetTestingModule());

  it('offersOnlyMyKeysAndTheModelsOfThePickedKey', () => {
    render();

    expect(drawer.keyOptions().map(option => option.label)).toEqual([
      'Groq personal',
      'Gemini personal',
    ]);
    drawer.pickKey('k1');
    expect(drawer.modelOptions().map(option => option.label)).toEqual([
      'openai/gpt-oss-120b',
      'nomic-embed-text',
    ]);
    drawer.pickKey('k2');
    expect(drawer.modelOptions().map(option => option.label)).toEqual(['gemini-2.5-flash']);
  });

  it('sendsTheKeyTheModelAndThePickedFunctionsInOneStep', () => {
    render();
    drawer.pickKey('k1');
    drawer.modelRef.set('k1|openai/gpt-oss-120b');
    drawer.toggle('MODERATOR', true);

    drawer.submit();

    expect(sent).toEqual([
      {
        credentialId: 'k1',
        modelId: 'openai/gpt-oss-120b',
        kind: 'chat',
        functions: ['TUTOR', 'MODERATOR'],
      },
    ]);
  });

  it('anEmbeddingModelOnlyGoesToEmbeddings', () => {
    render();
    drawer.pickKey('k1');
    drawer.modelRef.set('k1|nomic-embed-text');

    expect(drawer.functions()).toEqual(['EMBEDDING']);
    drawer.submit();
    expect(sent).toEqual([]);
    expect(drawer.functionsError()).toBe('admin.llm.setup.errors.functions');

    drawer.toggle('EMBEDDING', true);
    drawer.submit();
    expect(sent[0].functions).toEqual(['EMBEDDING']);
  });

  it('saysWhatIsMissingAndSendsNothing', () => {
    render();

    drawer.submit();
    expect(drawer.keyError()).toBe('admin.llm.setup.errors.key');
    drawer.pickKey('k1');
    expect(drawer.modelError()).toBe('admin.llm.setup.errors.model');
    expect(sent).toEqual([]);
  });

  it('warnsThatTheEvaluatorStaysPendingAndDoesNotSendTwiceWhileBusy', () => {
    const host = render();
    drawer.pickKey('k1');
    drawer.modelRef.set('k1|openai/gpt-oss-120b');
    drawer.toggle('EVALUATOR', true);
    fixture.detectChanges();

    expect(text(host)).toContain('El evaluador necesita calibración');
    fixture.componentRef.setInput('busy', true);
    drawer.submit();
    expect(sent).toEqual([]);
  });

  it('withoutKeysItSendsToMisClaves', () => {
    const host = render([]);
    let asked = 0;
    drawer.addKey.subscribe(() => asked++);

    expect(text(host)).toContain('Todavía no cargaste claves');
    drawer.addKey.emit();
    expect(asked).toBe(1);
  });

  it('showsWhyNothingWasApplied', () => {
    const host = render();
    fixture.componentRef.setInput('error', 'El modelo usa la key de otro docente');
    fixture.detectChanges();

    expect(text(host)).toContain('No se aplicó nada');
    expect(text(host)).toContain('El modelo usa la key de otro docente');
  });
});
