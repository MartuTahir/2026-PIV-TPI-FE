import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CASE, CATEGORIES, GOLDEN_CASE } from '../../data-access/moderation.fixture';
import { CaseDraft, CorpusCase } from '../../data-access/moderation.models';
import { CaseDrawerMode, CorpusCaseDrawerComponent } from './corpus-case-drawer.component';

describe('CorpusCaseDrawerComponent', () => {
  let fixture: ComponentFixture<CorpusCaseDrawerComponent>;
  let drawer: CorpusCaseDrawerComponent;

  function render(
    mode: CaseDrawerMode,
    corpusCase: CorpusCase | null = null,
    canEdit = true,
  ): void {
    TestBed.configureTestingModule({
      imports: [CorpusCaseDrawerComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CorpusCaseDrawerComponent);
    drawer = fixture.componentInstance;
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('corpusCase', corpusCase);
    fixture.componentRef.setInput('categories', CATEGORIES);
    fixture.componentRef.setInput('canEdit', canEdit);
    fixture.detectChanges();
  }

  function saved(): CaseDraft[] {
    const drafts: CaseDraft[] = [];
    drawer.saved.subscribe(draft => drafts.push(draft));
    return drafts;
  }

  afterEach(() => fixture?.destroy());

  it('save_refusesAnEmptyCase_andExplainsEveryMissingField', () => {
    render('create');
    const drafts = saved();

    drawer.save();

    expect(drafts).toEqual([]);
    expect(drawer.errors()).toEqual({
      candidate: 'Escribí el mensaje a moderar.',
      category: 'Elegí la categoría.',
      reason: 'Escribí el motivo del cambio.',
    });
  });

  it('category_decidesSeverityAndBlock_soTheLabelCannotContradictIt', () => {
    render('create');
    expect(drawer.severity()).toBeNull();

    drawer.category.set('threat');
    expect(drawer.severity()).toBe('HIGH');
    expect(drawer.selectedCategory()?.isProtected).toBe(true);

    drawer.category.set('colloquial');
    expect(drawer.severity()).toBe('LOW');
  });

  it('context_offersThePreviousMessageFirst_andAtMostThreePositions', () => {
    render('create');

    drawer.addContext();
    drawer.addContext();
    drawer.addContext();

    expect(drawer.context().map(row => row.position)).toEqual([-2, -1, 1]);
    expect(drawer.canAddContext()).toBe(false);
  });

  it('context_mustBeComplete_andPositionsCannotRepeat', () => {
    render('create');
    drawer.candidate.set('sos un inútil');
    drawer.category.set('insult');
    drawer.reason.set('motivo');
    drawer.addContext();
    const drafts = saved();

    drawer.save();
    expect(drafts).toEqual([]);
    expect(drawer.errors().context).toContain('Completá quién escribió');

    const [row] = drawer.context();
    drawer.updateContext(row.key, { senderId: 'a1', text: '¿quién rompió el build?' });
    drawer.addContext();
    const second = drawer.context()[0];
    drawer.updateContext(second.key, { senderId: 'a2', text: 'yo no fui' });
    drawer.setPosition(second.key, '-1');
    expect(drawer.errors().context).toBe('Hay dos mensajes de contexto en la misma posición.');
  });

  it('save_emitsTheTrimmedDraft', () => {
    render('create');
    const drafts = saved();
    drawer.candidate.set('  sos un inútil  ');
    drawer.category.set('insult');
    drawer.reason.set('motivo');
    drawer.addContext();
    drawer.updateContext(drawer.context()[0].key, { senderId: ' a1 ', text: ' hola ' });

    drawer.save();

    expect(drafts).toEqual([
      {
        candidate: 'sos un inútil',
        context: [{ position: -1, senderId: 'a1', text: 'hola' }],
        category: 'insult',
        doubtful: false,
        notes: '',
        reason: 'motivo',
      },
    ]);
  });

  it('edit_startsFromTheCase', () => {
    render('edit', CASE);

    expect(drawer.title()).toBe('Editar el caso c-009');
    expect(drawer.candidate()).toBe('sos un pelotudo');
    expect(drawer.context().length).toBe(2);
    expect(drawer.notes()).toBe('spike #9');
  });

  it('view_ofAGoldenCase_isReadOnlyAndOffersNoEdit', () => {
    render('view', GOLDEN_CASE);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Los casos del golden son de solo lectura');
    expect(host.textContent).not.toContain('Editar');
  });

  it('view_ofACalibrationCase_showsTheConversationInOrder', () => {
    render('view', CASE);
    const host = fixture.nativeElement as HTMLElement;
    const bubbles = [...host.querySelectorAll('.bubble')].map(bubble =>
      [...bubble.querySelectorAll('span')].map(span => span.textContent?.trim()).join(' '),
    );

    expect(bubbles).toEqual([
      'a2 tu código no compila',
      'a1 el tuyo tampoco',
      'Mensaje a moderar sos un pelotudo',
    ]);
  });
});
