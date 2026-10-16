import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { BehaviorSubject, EMPTY, of, Subject, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import {
  THEORY_ITEM_TYPES,
  TheoryItem,
  TheoryItemSummary,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { unsavedCompositionGuard } from '../../data-access/unsaved-composition.guard';
import { TheoryItemFormComponent } from '../../ui/theory-item-form/theory-item-form.component';
import { ComposeQuizPageComponent } from './compose-quiz-page.component';

const challengeId = '11111111-1111-4111-8111-111111111111';
const bankEndpoint = '/api/theoretical-challenge/items';
const firstQuestion: TheoryItemSummary = {
  itemId: 1,
  itemVersionId: 10,
  versionNumber: 2,
  statement: '¿Cuál es la complejidad de la búsqueda binaria?',
  type: 'MULTIPLE_CHOICE',
  authorId: 'teacher-1',
  totalVersions: 2,
  usedInContents: 0,
  createdAt: '2026-10-01T10:00:00',
};
const secondQuestion: TheoryItemSummary = {
  ...firstQuestion,
  itemId: 2,
  itemVersionId: 20,
  statement: 'TCP es orientado a conexión.',
  type: 'TRUE_FALSE',
};
const firstDetail: TheoryItem = {
  ...firstQuestion,
  payload: { options: ['O(log n)', 'O(n)'], multipleAnswers: false },
  criterion: { correctIndex: 0 },
};

@Component({ template: '' })
class QuizListStubComponent {}

describe('ComposeQuizPageComponent', () => {
  let fixture: ComponentFixture<ComposeQuizPageComponent>;
  let page: ComposeQuizPageComponent;
  let element: HTMLElement;
  let http: HttpTestingController;
  let router: Router;
  let compose: ReturnType<typeof vi.fn>;
  let reload: ReturnType<typeof vi.fn>;
  let getItem: ReturnType<typeof vi.fn>;
  let createItem: ReturnType<typeof vi.fn>;
  let updateItem: ReturnType<typeof vi.fn>;
  const params = new BehaviorSubject<ParamMap>(convertToParamMap({}));

  beforeEach(async () => {
    params.next(convertToParamMap({}));
    compose = vi
      .fn()
      .mockReturnValue(of({ contentId: 'content-1', totalPoints: 100, correction: 'IMMEDIATE' }));
    reload = vi.fn();
    getItem = vi.fn().mockReturnValue(of(firstDetail));
    createItem = vi.fn().mockReturnValue(of(firstDetail));
    updateItem = vi.fn().mockReturnValue(of(firstDetail));
    await TestBed.configureTestingModule({
      imports: [ComposeQuizPageComponent],
      providers: [
        provideRouter([
          { path: 'challenges/theoretical/quizzes', component: QuizListStubComponent },
        ]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        { provide: ContentCatalogService, useValue: { compose, reload } },
        { provide: TheoryBankService, useValue: { getItem, createItem, updateItem } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: params.getValue() },
            queryParamMap: params.asObservable(),
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(ComposeQuizPageComponent);
    page = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      fixture?.destroy();
      TestBed.resetTestingModule();
    }
  });

  function start(items: TheoryItemSummary[] = [firstQuestion, secondQuestion]): void {
    fixture.componentRef.setInput('challengeId', challengeId);
    fixture.detectChanges();
    TestBed.tick();
    const request = http.expectOne(request => request.url === bankEndpoint);
    expect(request.request.params.get('page')).toBe('0');
    request.flush({
      content: items,
      page: 0,
      size: 10,
      total_elements: items.length,
      total_pages: 1,
    });
    fixture.detectChanges();
  }

  it('shows one action pair in the empty state and no mock title or cohort field', () => {
    start();
    expect(element.textContent).toContain('Tu cuestionario está vacío');
    expect(element.textContent?.match(/Nueva pregunta/g)?.length).toBe(1);
    expect(element.textContent?.match(/Agregar del banco/g)?.length).toBe(1);
    expect(element.textContent).not.toContain('Cohorte');
    expect(element.querySelector('generic-input[label="Título del cuestionario"]')).toBeNull();
  });

  it('navigates Create question to the existing real editor route', () => {
    start();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    page.createQuestion();
    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/questions/new']);
  });

  it('opens the bank as a drawer and refetches with real search and type filters', () => {
    start();
    page.openBank();
    fixture.detectChanges();
    expect(element.querySelector('generic-drawer')).not.toBeNull();

    page.onSearchChange('binaria');
    TestBed.tick();
    const searchRequest = http.expectOne(request => request.url === bankEndpoint);
    expect(searchRequest.request.params.get('q')).toBe('binaria');
    searchRequest.flush({
      content: [firstQuestion],
      page: 0,
      size: 10,
      total_elements: 1,
      total_pages: 1,
    });

    page.onTypeChange('MULTIPLE_CHOICE');
    TestBed.tick();
    const typeRequest = http.expectOne(request => request.url === bankEndpoint);
    expect(typeRequest.request.params.get('type')).toBe('MULTIPLE_CHOICE');
    expect(typeRequest.request.params.get('q')).toBe('binaria');
    typeRequest.flush({
      content: [firstQuestion],
      page: 0,
      size: 10,
      total_elements: 1,
      total_pages: 1,
    });
  });

  it('does not refetch while typing in bank search until clicking Buscar or pressing Enter', async () => {
    start();
    page.openBank();
    fixture.detectChanges();

    page.onBankSearchInput('algoritmo');
    TestBed.tick();
    http.expectNone(request => request.url === bankEndpoint);
    expect(page.bankSearch()).toBe('');

    page.applyBankSearch();
    TestBed.tick();
    const searchRequest = http.expectOne(request => request.url === bankEndpoint);
    expect(searchRequest.request.params.get('q')).toBe('algoritmo');
    searchRequest.flush({
      content: [firstQuestion],
      page: 0,
      size: 10,
      total_elements: 1,
      total_pages: 1,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.bankSearch()).toBe('algoritmo');
    expect(page.pageItems().length).toBe(1);
  });

  it('moves focus into the bank modal and restores it to its trigger', () => {
    start();
    const trigger =
      Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(button =>
        button.textContent?.includes('Agregar del banco'),
      ) ?? null;
    expect(trigger).not.toBeNull();
    trigger?.focus();

    page.openBank();
    fixture.detectChanges();
    TestBed.tick();
    expect(element.querySelectorAll('.cdk-focus-trap-anchor').length).toBe(2);

    page.closeBank();
    fixture.detectChanges();
    TestBed.tick();
    expect(page.bankModalOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('prevents duplicate bank questions visibly and keeps only real selected data', () => {
    start();
    page.addItem(firstQuestion);
    page.addItem(firstQuestion);
    fixture.detectChanges();
    expect(
      page
        .selected()
        .flatMap(selection => (selection.kind === 'bank' ? [selection.item.itemVersionId] : [])),
    ).toEqual([10]);
    expect(page.isSelected(10)).toBe(true);
    expect(element.textContent).toContain(firstQuestion.statement);
    expect(element.textContent).not.toContain('Crear pregunta');
    expect(element.textContent?.match(/Agregar del banco/g)?.length).toBe(1);
  });

  it('loads a real question detail only when its preview opens', () => {
    start();
    page.addItem(firstQuestion);
    page.onPreviewChange(firstQuestion, true);
    fixture.detectChanges();
    expect(getItem).toHaveBeenCalledWith(1);
    expect(getItem).toHaveBeenCalledTimes(1);
    expect(element.textContent).toContain('O(log n)');
    page.onPreviewChange(firstQuestion, true);
    expect(getItem).toHaveBeenCalledTimes(1);
  });

  it('distributes points exactly and composes through the existing contract', () => {
    start();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    page.addItem(firstQuestion);
    page.addItem(secondQuestion);
    page.splitPointsEvenly();
    expect(page.selected().map(selection => selection.pointsInput)).toEqual(['50,00', '50,00']);
    expect(page.canSave()).toBe(true);
    page.save();
    expect(compose).toHaveBeenCalledWith(
      challengeId,
      [
        { itemVersionId: 10, order: 1, points: 50 },
        { itemVersionId: 20, order: 2, points: 50 },
      ],
      100,
      'CLASSIC',
      'FREE',
      'WALKWAY',
    );
    expect(reload).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/quizzes']);
  });

  it('offers SHORT_ANSWER, NUMERIC, and MISSING_WORD among draftTypeOptions', () => {
    start();
    const values = page.draftTypeOptions.map(opt => opt.value);
    expect(values).toContain('SHORT_ANSWER');
    expect(values).toContain('NUMERIC');
    expect(values).toContain('MISSING_WORD');
  });

  it('puts new questions at the top of the list, in the order they were added', () => {
    start();
    page.addItem(firstQuestion);
    page.pendingDraftType.set('TRUE_FALSE');
    page.quantityInput.set('2');
    page.addDrafts();
    page.pendingDraftType.set('NUMERIC');
    page.addDrafts();
    fixture.detectChanges();

    expect(
      page.selected().map(selection => (selection.kind === 'draft' ? selection.type : 'bank')),
    ).toEqual(['NUMERIC', 'TRUE_FALSE', 'TRUE_FALSE', 'bank']);
    expect(element.querySelector('#question-card-0 app-theory-item-form')).not.toBeNull();
  });

  it('previews a new question like a bank one once the professor marks it ready', () => {
    start();
    page.pendingDraftType.set('TRUE_FALSE');
    page.addDrafts();
    fixture.detectChanges();
    const form = fixture.debugElement.query(By.directive(TheoryItemFormComponent))
      .componentInstance as TheoryItemFormComponent;
    form.statement.set('El sol es una estrella');
    page.setPoints(0, '100');
    fixture.detectChanges();
    const card = (): HTMLElement => element.querySelector<HTMLElement>('#question-card-0')!;

    // While it is being written there is the editor, not a preview.
    expect(card().querySelector('generic-disclosure')).toBeNull();

    page.toggleEditor(page.selected()[0]);
    fixture.detectChanges();

    const preview = card().querySelector('generic-disclosure');
    expect(preview?.getAttribute('title') ?? preview?.textContent).toContain('Vista previa');
    const view = preview?.querySelector('app-theory-question-view');
    expect(view?.textContent).toContain('El sol es una estrella');
    expect(view?.textContent).toContain('Verdadero');
    expect(view?.textContent).toContain('100,00 pts');
  });

  it('opens the preview of a chosen question from its arrow alone', () => {
    start();
    page.addItem(firstQuestion);
    fixture.detectChanges();

    const preview = element.querySelector('#question-card-0 generic-disclosure');
    expect(preview?.classList.contains('arrow-only')).toBe(true);
    expect(preview?.getAttribute('summary') ?? '').toBe('');
    expect(preview?.textContent).not.toContain('Cómo verá esta pregunta el estudiante');
  });

  it('summarizes a chosen question with code by its text alone', () => {
    start();
    page.addItem({ ...firstQuestion, statement: '¿Qué imprime?\n\n```java\nprint(6);\n```' });
    fixture.detectChanges();

    expect(page.navigatorItems()[0].statement).toBe('¿Qué imprime?');
    expect(element.querySelector('#question-card-0 h3')?.textContent?.trim()).toBe('¿Qué imprime?');
  });

  it('creates an inline question in the bank before composing the quiz', () => {
    start();
    page.pendingDraftType.set('TRUE_FALSE');
    page.addDrafts();
    fixture.detectChanges();
    const form = fixture.debugElement.query(By.directive(TheoryItemFormComponent))
      .componentInstance as TheoryItemFormComponent;
    form.statement.set('HTTP is stateless');
    page.setPoints(0, '100');
    fixture.detectChanges();

    page.save();

    expect(createItem).toHaveBeenCalledWith({
      statement: 'HTTP is stateless',
      type: 'TRUE_FALSE',
      payload: {},
      criterion: { correctValue: true },
    });
    expect(compose).toHaveBeenCalledWith(
      challengeId,
      [{ itemVersionId: 10, order: 1, points: 100 }],
      100,
      'CLASSIC',
      'FREE',
      'WALKWAY',
    );
  });

  it('composes the validated snapshot if controls change while an inline save is pending', () => {
    const pendingCreate = new Subject<TheoryItem>();
    createItem.mockReturnValue(pendingCreate);
    start();
    page.pendingDraftType.set('TRUE_FALSE');
    page.addDrafts();
    fixture.detectChanges();
    const form = fixture.debugElement.query(By.directive(TheoryItemFormComponent))
      .componentInstance as TheoryItemFormComponent;
    form.statement.set('HTTP is stateless');
    page.setPoints(0, '100');

    page.save();
    page.setPoints(0, '50');
    page.onGradeScaleChange('10');
    pendingCreate.next(firstDetail);
    pendingCreate.complete();

    expect(compose).toHaveBeenCalledWith(
      challengeId,
      [{ itemVersionId: 10, order: 1, points: 100 }],
      100,
      'CLASSIC',
      'FREE',
      'WALKWAY',
    );
  });

  it('reorders questions by keyboard and drag', () => {
    start();
    page.addItem(firstQuestion);
    page.addItem(secondQuestion);
    page.moveWithKeyboard(new KeyboardEvent('keydown', { key: 'ArrowDown' }), 0, 1);
    expect(page.selected().map(selection => selection.key)).toEqual(['bank-20', 'bank-10']);

    page.dropQuestion({ previousIndex: 1, currentIndex: 0 } as never);
    expect(page.selected().map(selection => selection.key)).toEqual(['bank-10', 'bank-20']);
  });

  it('confirms before leaving a composition for create or edit', () => {
    start();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    page.addItem(firstQuestion);

    page.createQuestion();
    expect(page.pendingNavigation()).toEqual({ kind: 'create' });
    expect(navigate).not.toHaveBeenCalled();
    page.cancelNavigation();

    page.editQuestion(firstQuestion);
    expect(page.pendingNavigation()).toEqual({ kind: 'edit', itemId: 1 });
    page.confirmNavigation();
    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/questions', 1, 'edit']);
  });

  it('shows a safe generic message when saving fails with an unknown error', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    compose.mockReturnValue(throwError(() => null));

    page.save();

    expect(page.submitError()).toBe('Ocurrió un error inesperado al procesar la solicitud');
  });

  it('explains a backend total mismatch', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    compose.mockReturnValue(
      throwError(() => ({
        error: { message: 'points: content.points.total_mismatch;sum: 90.00' },
      })),
    );

    page.save();

    expect(page.submitError()).toContain('faltan');
  });

  it('translates the 422 of a wizard quiz composed in the arcade mode (HU74)', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    compose.mockReturnValue(
      throwError(() => ({
        error: { message: 'presentation_mode: content.wizard.arcade_not_allowed' },
      })),
    );

    page.save();

    expect(page.submitError()).toContain('mago no se puede componer en modo arcade');
  });

  it('shows a preview error without removing the selected question', () => {
    start();
    getItem.mockReturnValue(throwError(() => new Error('offline')));
    page.addItem(firstQuestion);
    page.onPreviewChange(firstQuestion, true);
    fixture.detectChanges();

    expect(page.previewHasError(10)).toBe(true);
    expect(element.textContent).toContain('No pudimos cargar la vista previa');
    expect(page.selected().length).toBe(1);
  });

  it('changes the grade scale without changing the stored scoring contract', () => {
    start();
    page.addItem(firstQuestion);
    page.addItem(secondQuestion);
    page.setPoints(0, '50');
    page.setPoints(1, '50');
    page.onGradeScaleChange('10');
    expect(page.selected().map(selection => selection.pointsInput)).toEqual(['5,00', '5,00']);
    page.save();
    expect(compose).toHaveBeenCalledWith(
      challengeId,
      [
        { itemVersionId: 10, order: 1, points: 50 },
        { itemVersionId: 20, order: 2, points: 50 },
      ],
      10,
      'CLASSIC',
      'FREE',
      'WALKWAY',
    );
  });

  it('blocks save for invalid route ids and incomplete scores', () => {
    start();
    page.addItem(firstQuestion);
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toContain('Falta el puntaje');
    fixture.componentRef.setInput('challengeId', 'invalid');
    fixture.detectChanges();
    expect(page.disabledReason()).toContain('identificador del desafío');
    page.save();
    expect(compose).not.toHaveBeenCalled();
  });

  it('keeps the bank readable as empty values while its request is in error', async () => {
    fixture.componentRef.setInput('challengeId', challengeId);
    fixture.detectChanges();
    TestBed.tick();
    http
      .expectOne(request => request.url === bankEndpoint)
      .flush('unavailable', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(page.bank.status()).toBe('error');
    expect(page.bank.error()).toBeTruthy();
    expect(page.bank.hasValue()).toBe(false);
    expect(page.pageItems()).toEqual([]);
    expect(page.totalPages()).toBe(0);
    expect(page.bankIsEmpty()).toBe(false);

    page.openBank();
    fixture.detectChanges();
    expect(element.textContent).toContain('No pudimos cargar el banco de preguntas.');
  });

  it('offers every bank question type in the type filter', () => {
    start();
    expect(page.typeOptions().map(option => option.value)).toEqual(['ALL', ...THEORY_ITEM_TYPES]);
    expect(page.typeOptions().map(option => option.label)).toContain('Respuesta corta');
  });

  it('cancels a save in flight when the page is reused for another challenge', () => {
    const pendingCompose = new Subject<unknown>();
    compose.mockReturnValue(pendingCompose);
    start();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    page.save();
    expect(pendingCompose.observed).toBe(true);

    fixture.componentRef.setInput('challengeId', '22222222-2222-4222-8222-222222222222');
    fixture.detectChanges();
    TestBed.tick();

    expect(pendingCompose.observed).toBe(false);
    expect(page.submitting()).toBe(false);
    pendingCompose.next({ contentId: 'content-1', totalPoints: 100, correction: 'IMMEDIATE' });
    expect(reload).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('cancels a save in flight when the page is left', () => {
    const pendingCompose = new Subject<unknown>();
    compose.mockReturnValue(pendingCompose);
    start();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    page.save();

    fixture.destroy();

    expect(pendingCompose.observed).toBe(false);
    pendingCompose.next({ contentId: 'content-1', totalPoints: 100, correction: 'IMMEDIATE' });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('holds back an outside navigation until the unsaved composition is confirmed', () => {
    start();
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const leaveTo = (url: string): unknown =>
      TestBed.runInInjectionContext(() =>
        unsavedCompositionGuard(page, null as never, null as never, { url } as RouterStateSnapshot),
      );

    expect(leaveTo('/dashboard')).toBe(true);

    page.addItem(firstQuestion);
    page.openBank();
    expect(leaveTo('/dashboard')).toBe(false);
    expect(page.pendingNavigation()).toEqual({ kind: 'route', url: '/dashboard' });
    expect(page.bankModalOpen()).toBe(false);

    page.cancelNavigation();
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(leaveTo('/dashboard')).toBe(false);

    page.confirmNavigation();
    expect(navigateByUrl).toHaveBeenCalledWith('/dashboard');
    expect(leaveTo('/dashboard')).toBe(true);
  });

  it('lets the navigation of a finished save through the leave guard', () => {
    start();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    page.addItem(firstQuestion);
    page.setPoints(0, '100');

    page.save();

    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/quizzes']);
    expect(page.canLeave('/challenges/theoretical/quizzes')).toBe(true);
  });

  describe('authoring return context', () => {
    const courseReturnUrl = '/courses/cohort-1/challenges';

    /** Sends the query params a course entry carries and lets the page read them. */
    const openWithContext = (values: Record<string, string>): void => {
      params.next(convertToParamMap(values));
      fixture.detectChanges();
      TestBed.tick();
    };

    it('keeps Back on the challenges hub when the entry has no context', () => {
      start();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      page.requestBack();

      expect(navigate).toHaveBeenCalledWith(['/challenges']);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('takes Back to the course return URL when the entry carries one', () => {
      openWithContext({
        origin: 'course',
        courseCohortId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        sectionId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        returnUrl: courseReturnUrl,
      });
      start();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      page.requestBack();

      expect(navigateByUrl).toHaveBeenCalledWith(courseReturnUrl);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('names the back action after the course when the entry carries a return URL', () => {
      start();
      const backLabel = (): string | null =>
        element.querySelector<HTMLElement>('.back-button')?.getAttribute('aria-label') ?? null;

      expect(backLabel()).toBe('Catálogo de desafíos');

      openWithContext({ returnUrl: courseReturnUrl });

      expect(backLabel()).toBe('Volver al curso');
    });

    it('asks before leaving a composition and resumes to the course return URL on confirm', () => {
      openWithContext({ returnUrl: courseReturnUrl });
      start();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      page.addItem(firstQuestion);

      page.requestBack();
      expect(page.pendingNavigation()).toEqual({ kind: 'back' });
      expect(navigateByUrl).not.toHaveBeenCalled();

      page.cancelNavigation();
      expect(page.pendingNavigation()).toBeNull();
      expect(navigateByUrl).not.toHaveBeenCalled();

      page.requestBack();
      page.confirmNavigation();
      expect(navigateByUrl).toHaveBeenCalledWith(courseReturnUrl);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('returns to the course return URL only after the composition is saved', () => {
      openWithContext({ returnUrl: courseReturnUrl });
      start();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      page.addItem(firstQuestion);
      page.setPoints(0, '100');

      page.save();

      expect(compose).toHaveBeenCalled();
      expect(navigateByUrl).toHaveBeenCalledWith(courseReturnUrl);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('keeps the professor on the page when the save fails, despite the return context', () => {
      openWithContext({ returnUrl: courseReturnUrl });
      start();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      page.addItem(firstQuestion);
      page.setPoints(0, '100');
      compose.mockReturnValue(throwError(() => new Error('offline')));

      page.save();

      expect(page.submitError()).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('follows query updates and falls back to the hub for unsafe return URLs', () => {
      openWithContext({ returnUrl: courseReturnUrl });
      start();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      openWithContext({ returnUrl: '/courses/cohort-2/challenges' });
      page.requestBack();
      expect(navigateByUrl).toHaveBeenCalledWith('/courses/cohort-2/challenges');
      expect(navigate).not.toHaveBeenCalled();

      navigateByUrl.mockClear();
      openWithContext({ returnUrl: 'https://evil.example/steal' });
      page.requestBack();
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/challenges']);

      navigateByUrl.mockClear();
      navigate.mockClear();
      openWithContext({ returnUrl: '//evil.example/steal' });
      page.requestBack();
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/challenges']);
    });

    it('keeps Create and Edit on the question editor routes with a return context', () => {
      openWithContext({ returnUrl: courseReturnUrl });
      start();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      page.createQuestion();

      expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/questions/new']);
      expect(navigateByUrl).not.toHaveBeenCalled();

      navigate.mockClear();
      page.editQuestion(firstQuestion);

      expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/questions', 1, 'edit']);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });
  });

  it('keeps a draft the bank rejected and never creates the saved ones twice on retry', () => {
    const secondDetail: TheoryItem = { ...firstDetail, itemId: 2, itemVersionId: 20 };
    createItem
      .mockReturnValueOnce(of(firstDetail))
      .mockReturnValueOnce(
        throwError(() => ({ error: { message: 'statement: El enunciado ya existe' } })),
      );
    start();
    page.pendingDraftType.set('TRUE_FALSE');
    page.quantityInput.set('2');
    page.addDrafts();
    fixture.detectChanges();
    const forms = fixture.debugElement
      .queryAll(By.directive(TheoryItemFormComponent))
      .map(debug => debug.componentInstance as TheoryItemFormComponent);
    forms[0].statement.set('HTTP is stateless');
    forms[1].statement.set('TCP is connectionless');
    page.splitPointsEvenly();
    fixture.detectChanges();
    const rejectedKey = page.selected()[1].key;

    page.save();
    fixture.detectChanges();

    expect(createItem).toHaveBeenCalledTimes(2);
    expect(compose).not.toHaveBeenCalled();
    expect(page.submitting()).toBe(false);
    expect(page.submitError()).toContain('No se pudo guardar la pregunta');
    expect(page.draftErrors()).toEqual({ [rejectedKey]: { statement: 'El enunciado ya existe' } });
    expect(page.isExpanded(rejectedKey)).toBe(true);
    expect(page.selected().map(selection => selection.kind)).toEqual(['bank', 'draft']);

    createItem.mockReturnValueOnce(of(secondDetail));
    page.save();

    expect(createItem).toHaveBeenCalledTimes(3);
    expect(createItem.mock.calls.map(call => (call[0] as { statement: string }).statement)).toEqual(
      ['HTTP is stateless', 'TCP is connectionless', 'TCP is connectionless'],
    );
    expect(compose).toHaveBeenCalledWith(
      challengeId,
      [
        { itemVersionId: 10, order: 1, points: 50 },
        { itemVersionId: 20, order: 2, points: 50 },
      ],
      100,
      'CLASSIC',
      'FREE',
      'WALKWAY',
    );
  });

  it('clears in-progress composition when Angular reuses the page for another challenge', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    fixture.componentRef.setInput('challengeId', '22222222-2222-4222-8222-222222222222');
    fixture.detectChanges();
    TestBed.tick();
    expect(page.selected()).toEqual([]);
    expect(page.totalCents()).toBe(0);
  });

  it('computes navigatorItems accurately for bank questions and drafts', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '50');
    page.pendingDraftType.set('TRUE_FALSE');
    page.addDrafts();
    fixture.detectChanges();

    const items = page.navigatorItems();
    expect(items.length).toBe(2);

    expect(items[0].kind).toBe('draft');
    expect(items[0].isComplete).toBe(false);
    expect(items[0].points).toBe('');

    expect(items[1].statement).toBe(firstQuestion.statement);
    expect(items[1].kind).toBe('bank');
    expect(items[1].isComplete).toBe(true);
    expect(items[1].points).toBe('50');
  });

  it('highlights the target question card and sets activeQuestionIndex on jump', () => {
    start();
    page.addItem(firstQuestion);
    fixture.detectChanges();

    const scrollSpy = vi.fn();
    const card = element.querySelector('#question-card-0');
    if (card) {
      card.scrollIntoView = scrollSpy;
    }

    page.onJumpToQuestion(0);
    fixture.detectChanges();

    expect(page.activeQuestionIndex()).toBe(0);
    expect(element.querySelector('#question-card-0')?.classList.contains('is-highlighted')).toBe(
      true,
    );
    if (card) {
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    }
  });

  it('PR475: saves a bank edit after closing its editor', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    page.toggleEditor(page.selected()[0]);
    fixture.detectChanges();
    const form = page.formOf(page.selected()[0].key)!;
    form.statement.set('Edited and collapsed question');
    page.toggleEditor(page.selected()[0]);
    fixture.detectChanges();
    page.save();
    expect(updateItem).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ statement: 'Edited and collapsed question' }),
    );
  });

  it('PR475: opening a bank question without editing creates no version', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    page.toggleEditor(page.selected()[0]);
    fixture.detectChanges();
    page.save();
    expect(updateItem).not.toHaveBeenCalled();
    expect(compose).toHaveBeenCalled();
  });

  it('PR475: retrying composition does not version an item already saved', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    page.toggleEditor(page.selected()[0]);
    fixture.detectChanges();
    page.formOf(page.selected()[0].key)!.statement.set('Edited question');
    updateItem.mockReturnValue(
      of({ ...firstDetail, statement: 'Edited question', itemVersionId: 99 }),
    );
    compose.mockReturnValueOnce(throwError(() => new Error('Offline')));
    page.save();
    fixture.detectChanges();
    page.save();
    expect(updateItem).toHaveBeenCalledTimes(1);
    expect(compose).toHaveBeenLastCalledWith(
      challengeId,
      [{ itemVersionId: 99, order: 1, points: 100 }],
      100,
      'CLASSIC',
      'FREE',
      'WALKWAY',
    );
  });

  it('toggles inline editor for bank questions without leaving the page and updates on save', () => {
    start();
    page.addItem(firstQuestion);
    page.setPoints(0, '100');
    fixture.detectChanges();

    // Clicking edit toggles inline form and fetches detail
    page.toggleEditor(page.selected()[0]);
    fixture.detectChanges();

    expect(getItem).toHaveBeenCalledWith(1);
    expect(page.isExpanded(page.selected()[0].key)).toBe(true);

    const form = fixture.debugElement.query(By.directive(TheoryItemFormComponent))
      .componentInstance as TheoryItemFormComponent;
    expect(form).toBeTruthy();
    form.statement.set('Pregunta editada desde el cuestionario');
    fixture.detectChanges();

    page.save();

    expect(updateItem).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        statement: 'Pregunta editada desde el cuestionario',
        type: 'MULTIPLE_CHOICE',
      }),
    );
    expect(compose).toHaveBeenCalledWith(
      challengeId,
      [{ itemVersionId: 10, order: 1, points: 100 }],
      100,
      'CLASSIC',
      'FREE',
      'WALKWAY',
    );
  });

  describe('arcade mode and navigation (HU74)', () => {
    const openAnswer: TheoryItemSummary = {
      ...firstQuestion,
      itemId: 3,
      itemVersionId: 30,
      statement: 'Explicá por qué TCP es confiable',
      type: 'OPEN_ANSWER',
    };

    it('composes in the arcade mode the professor picked (HU74 CA1)', () => {
      start();
      page.addItem(firstQuestion);
      page.splitPointsEvenly();
      page.presentationMode.set('ARCADE');

      page.save();

      expect(compose).toHaveBeenCalledWith(
        challengeId,
        [{ itemVersionId: 10, order: 1, points: 100 }],
        100,
        'ARCADE',
        'FREE',
        'WALKWAY',
      );
    });

    it('composes forward only when the professor picks it, in the classic mode too', () => {
      start();
      page.addItem(firstQuestion);
      page.splitPointsEvenly();

      page.onNavigationChange('FORWARD_ONLY');
      page.save();

      expect(compose).toHaveBeenCalledWith(
        challengeId,
        [{ itemVersionId: 10, order: 1, points: 100 }],
        100,
        'CLASSIC',
        'FORWARD_ONLY',
        'WALKWAY',
      );
    });

    it('offers the level and the world notice only in the arcade mode', () => {
      start();
      expect(element.textContent).not.toContain('Forma del nivel');
      expect(element.textContent).not.toContain('El escenario lo pone el mundo del roadmap');

      page.presentationMode.set('ARCADE');
      fixture.detectChanges();

      expect(element.textContent).toContain('Forma del nivel');
      expect(element.textContent).toContain('El escenario lo pone el mundo del roadmap');
    });

    it('lists the tower disabled, as coming soon, and keeps the walkway as the level', () => {
      start();

      const tower = page.levelKindOptions().find(option => option.value === 'TOWER');
      expect(tower?.disabled).toBe(true);
      expect(tower?.label).toContain('Próximamente');
      expect(page.levelKind()).toBe('WALKWAY');
    });

    it('warns in the arcade mode that an open answer is corrected by hand (HU13, HU74)', () => {
      start();
      page.addItem(openAnswer);
      fixture.detectChanges();
      expect(element.textContent).not.toContain('Tiene respuestas abiertas');

      page.presentationMode.set('ARCADE');
      fixture.detectChanges();

      expect(element.textContent).toContain('Tiene respuestas abiertas');
      expect(element.textContent).toContain('va a ver su nota recién cuando las corrijas');
    });

    it('does not warn about open answers in the arcade mode when there are none', () => {
      start();
      page.addItem(firstQuestion);
      page.presentationMode.set('ARCADE');
      fixture.detectChanges();

      expect(element.textContent).not.toContain('Tiene respuestas abiertas');
    });

    it('shows the mechanic of each chosen question only in the arcade mode', () => {
      start();
      page.addItem(firstQuestion);
      fixture.detectChanges();
      expect(element.querySelector('.mechanic-badge')).toBeNull();

      page.presentationMode.set('ARCADE');
      fixture.detectChanges();

      const badge = element.querySelector<HTMLElement>('.mechanic-badge');
      expect(badge?.textContent.trim()).toBe('Puertas');
      expect(badge?.getAttribute('title')).toContain('Puertas');
      expect(getItem).toHaveBeenCalledWith(1);
    });

    it('names a multiple choice with several correct answers as dialog', () => {
      start();
      getItem.mockReturnValue(
        of({ ...firstDetail, payload: { options: ['a', 'b'], multipleAnswers: true } }),
      );
      page.presentationMode.set('ARCADE');
      page.addItem(firstQuestion);
      fixture.detectChanges();

      expect(page.arcadeMechanic(page.selected()[0])).toBe('DIALOG');
    });

    it('leaves the mechanic out while the payload of a bank question has not arrived', () => {
      start();
      getItem.mockReturnValue(EMPTY);
      page.presentationMode.set('ARCADE');
      page.addItem(firstQuestion);

      expect(page.arcadeMechanic(page.selected()[0])).toBeNull();
    });
  });

  describe('step by step composition', () => {
    const panel = (id: string): HTMLElement =>
      element.querySelector<HTMLElement>(`[data-step="${id}"]`)!;
    const visiblePanels = (): string[] =>
      Array.from(element.querySelectorAll<HTMLElement>('[data-step]'))
        .filter(node => !node.hidden)
        .map(node => node.dataset['step']!);
    const footerButton = (label: string): HTMLButtonElement | undefined =>
      Array.from(element.querySelectorAll<HTMLButtonElement>('.step-footer button')).find(
        button => button.textContent?.trim() === label,
      );

    it('shows the four steps in order and starts on the game mode', () => {
      start();

      expect(page.steps().map(step => step.label)).toEqual([
        'Modo de juego',
        'Preguntas',
        'Puntaje',
        'Revisar y guardar',
      ]);
      expect(element.querySelector('generic-stepper')).not.toBeNull();
      expect(visiblePanels()).toEqual(['mode']);
    });

    it('lets the stepper say what the steps are, without a description under the title', () => {
      start();

      expect(element.querySelector('.page-description')).toBeNull();
      expect(element.textContent).not.toContain('Reuní las preguntas');
    });

    it('keeps the game mode apart from the questions', () => {
      start();

      expect(panel('mode').querySelector('app-quiz-mode-step')).not.toBeNull();
      expect(panel('mode').querySelector('.question-list, .empty-frame')).toBeNull();
      expect(panel('questions').querySelector('app-quiz-mode-step')).toBeNull();
    });

    it('does not let the professor past the questions step without questions', () => {
      start();
      page.nextStep();
      fixture.detectChanges();

      expect(visiblePanels()).toEqual(['questions']);
      expect(footerButton('Siguiente')?.disabled).toBe(true);
      expect(element.querySelector('.step-footer')?.textContent).toContain(
        'Agregá al menos una pregunta',
      );
      expect(page.steps()[2].locked).toBe(true);
      expect(page.steps()[3].locked).toBe(true);

      page.nextStep();
      page.goToStep(3);
      fixture.detectChanges();
      expect(visiblePanels()).toEqual(['questions']);
    });

    it('moves the points out of the question cards into the points step', () => {
      start();
      page.addItem(firstQuestion);
      fixture.detectChanges();

      expect(panel('questions').querySelector('.points-field')).toBeNull();
      expect(panel('points').querySelectorAll('app-quiz-points-step generic-input').length).toBe(1);
    });

    it('walks forward to the review and saves only from there', () => {
      start();
      page.addItem(firstQuestion);
      page.nextStep();
      page.nextStep();
      fixture.detectChanges();
      expect(visiblePanels()).toEqual(['points']);
      expect(footerButton('Guardar cuestionario')).toBeUndefined();
      expect(footerButton('Siguiente')?.disabled).toBe(true);

      page.splitPointsEvenly();
      page.nextStep();
      fixture.detectChanges();

      expect(visiblePanels()).toEqual(['review']);
      expect(panel('review').textContent).toContain('Clásico');
      expect(panel('review').textContent).toContain(firstQuestion.statement);
      footerButton('Guardar cuestionario')!.click();
      expect(compose).toHaveBeenCalledTimes(1);
    });

    it('goes back to any earlier step, and the review links to each one', () => {
      start();
      page.addItem(firstQuestion);
      page.splitPointsEvenly();
      page.goToStep(3);
      fixture.detectChanges();
      expect(visiblePanels()).toEqual(['review']);

      page.previousStep();
      fixture.detectChanges();
      expect(visiblePanels()).toEqual(['points']);

      page.goToStep(3);
      fixture.detectChanges();
      const editMode = panel('review').querySelector<HTMLButtonElement>(
        '[data-edit-step="0"] button',
      );
      editMode!.click();
      fixture.detectChanges();
      expect(visiblePanels()).toEqual(['mode']);
    });

    it('keeps an unfinished new question while the professor visits other steps', () => {
      start();
      page.goToStep(1);
      page.pendingDraftType.set('TRUE_FALSE');
      page.addDrafts();
      fixture.detectChanges();
      const form = fixture.debugElement.query(By.directive(TheoryItemFormComponent))
        .componentInstance as TheoryItemFormComponent;
      form.statement.set('El sol es una estrella');

      page.goToStep(0);
      fixture.detectChanges();
      page.goToStep(1);
      fixture.detectChanges();

      expect(page.draftStatement(page.selected()[0].key)).toBe('El sol es una estrella');
    });

    it('takes the professor back to the questions when the bank rejects a new one', () => {
      start();
      page.pendingDraftType.set('TRUE_FALSE');
      page.addDrafts();
      fixture.detectChanges();
      const form = fixture.debugElement.query(By.directive(TheoryItemFormComponent))
        .componentInstance as TheoryItemFormComponent;
      form.statement.set('El sol es una estrella');
      fixture.detectChanges();
      page.setPoints(0, '100');
      createItem.mockReturnValue(
        throwError(() => ({ error: { message: 'statement: El enunciado ya existe' } })),
      );
      page.goToStep(3);

      page.save();
      fixture.detectChanges();

      expect(visiblePanels()).toEqual(['questions']);
    });

    it('starts over on the game mode when the page is reused for another challenge', () => {
      start();
      page.addItem(firstQuestion);
      page.goToStep(1);

      fixture.componentRef.setInput('challengeId', '22222222-2222-4222-8222-222222222222');
      fixture.detectChanges();
      TestBed.tick();

      expect(page.currentStep()).toBe(0);
    });
  });
});
