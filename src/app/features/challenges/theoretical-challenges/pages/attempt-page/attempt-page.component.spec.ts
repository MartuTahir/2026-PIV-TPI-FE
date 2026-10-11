import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { DEV_GATE } from '../../data-access/dev-attempts';
import { ChallengeWorldService } from '../../data-access/roadmap-world';
import { ArcadeWalkwayComponent } from '../../ui/arcade-walkway/arcade-walkway.component';
import { ARCADE_SCENES } from '../../ui/arcade-walkway/arcade-scenes';
import { AttemptResult } from '../../data-access/student-attempt.models';
import { StudentAttemptService } from '../../data-access/student-attempt.service';
import { PET_KINDS } from '../../data-access/student-pet';
import { AUTOSAVE_DELAY_MS, AttemptPageComponent } from './attempt-page.component';

/** Waits for the test attempts to load on demand (they come with an `import()`). */
const settleDevAttempts = async (): Promise<void> => {
  await vi.dynamicImportSettled();
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
};

describe('AttemptPageComponent', () => {
  const ATTEMPT = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const open: AttemptResult = {
    attemptId: ATTEMPT,
    status: 'OPEN',
    submitted: false,
    correction: null,
    grade: null,
    submittedAt: null,
    items: [],
  };
  const view = {
    contentId: 'c-1',
    questions: [
      {
        itemVersionId: 7,
        statement: 'Java compila a bytecode',
        type: 'TRUE_FALSE',
        points: 100,
        payload: {},
      },
    ],
    draft: null,
  };

  const service = {
    view: vi.fn(),
    result: vi.fn(),
    saveDraft: vi.fn(),
    submit: vi.fn(),
  };

  let fixture: ComponentFixture<AttemptPageComponent>;

  const pageText = (): string =>
    (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  const render = (): AttemptPageComponent => {
    fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', ATTEMPT);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    Object.values(service).forEach(mock => mock.mockReset());
    service.view.mockReturnValue(of(view));
    service.result.mockReturnValue(of(open));
    service.saveDraft.mockReturnValue(of({ savedAt: '2026-09-26T15:00:00Z' }));
    TestBed.configureTestingModule({
      providers: [{ provide: StudentAttemptService, useValue: service }, provideFakeI18n()],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('loads the questions and restores the saved draft', () => {
    service.view.mockReturnValue(
      of({
        ...view,
        draft: { answers: [{ itemVersionId: 7, response: { value: true } }], savedAt: 'x' },
      }),
    );
    const page = render();

    expect(service.view).toHaveBeenCalledWith(ATTEMPT);
    expect(page.answers()).toEqual({ 7: { value: true } });
    expect(page.saveState()).toBe('saved');
  });

  it('autosaves once, shortly after the last change (HU61)', () => {
    const page = render();

    page.answer(7, { value: false });
    page.answer(7, { value: true });
    expect(service.saveDraft).not.toHaveBeenCalled();

    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(service.saveDraft).toHaveBeenCalledWith(ATTEMPT, [
      { itemVersionId: 7, response: { value: true } },
    ]);
    expect(page.saveState()).toBe('saved');
  });

  it('shows the save error instead of staying in "saving"', () => {
    service.saveDraft.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const page = render();

    page.answer(7, { value: true });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(page.saveState()).toBe('error');
  });

  it('translates the 409 of a forward only draft by its key (HU74)', () => {
    service.saveDraft.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'answers: attempt.navigation.forward_only' },
          }),
      ),
    );
    const page = render();

    page.answer(7, { value: true });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(page.saveState()).toBe('error');
    // The fake i18n answers with the key: the raw text of the backend is not shown.
    expect(page.saveError()).toBe('theoretical.attempt.errors.forwardOnly');
  });

  it('keeps the message of any other save error (HU74)', () => {
    service.saveDraft.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({ status: 409, error: { message: 'El intento ya se entregó' } }),
      ),
    );
    const page = render();

    page.answer(7, { value: true });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(page.saveError()).toBe('El intento ya se entregó');
  });

  it('flushes the pending answer before submitting, then shows the grade and its detail (HU62)', () => {
    service.submit.mockReturnValue(
      of({
        ...open,
        status: 'GRADED',
        submitted: true,
        correction: 'IMMEDIATE',
        grade: 100,
        items: [{ itemVersionId: 7, pointsObtained: 100, pointsPossible: 100 }],
      }),
    );
    const page = render();

    page.answer(7, { value: true });
    page.submit();
    fixture.detectChanges();

    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(service.submit).toHaveBeenCalledWith(ATTEMPT);
    expect(page.submitted()).toBe(true);
    expect(pageText()).toContain('Tu nota: 100,00 / 100');
    const row = (fixture.nativeElement as HTMLElement).querySelector('.result-row');
    expect(row?.querySelector('.statement')?.textContent?.trim()).toBe(
      '1. Java compila a bytecode',
    );
    expect(row?.querySelector('.outcome-label')?.textContent?.trim()).toBe('Correcta');
    expect(row?.querySelector('.points')?.textContent?.trim()).toBe('100,00 / 100,00 pts');

    // Entregado: ya no se guarda nada.
    page.answer(7, { value: false });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(service.saveDraft).toHaveBeenCalledTimes(1);
  });

  describe('once the deadline passed (DEADLINE_PASSED)', () => {
    beforeEach(() => {
      service.result.mockReturnValue(of({ ...open, status: 'DEADLINE_PASSED' }));
    });

    it('shows it is pending and no longer lets the student answer', () => {
      const page = render();

      expect(page.canAnswer()).toBe(false);
      expect(pageText()).toContain('Pendiente de corrección');
      page.answer(7, { value: true });
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
      expect(service.saveDraft).not.toHaveBeenCalled();
    });

    it('still offers to submit, without saving, so the attempt gets closed', () => {
      service.submit.mockReturnValue(
        of({ ...open, status: 'NO_ANSWERS', submitted: true, correction: 'IMMEDIATE' }),
      );
      const page = render();
      expect(pageText()).toContain('Entregar');

      page.confirming.set(true);
      expect(page.confirmMessage()).toContain('antes del plazo');
      page.submit();
      fixture.detectChanges();

      expect(service.saveDraft).not.toHaveBeenCalled();
      expect(service.submit).toHaveBeenCalledWith(ATTEMPT);
      expect(pageText()).toContain('Entregado sin respuestas');
      expect(pageText()).not.toContain('Entregar');
    });
  });

  it('shows the professor is grading and keeps the answers read-only (UNDER_REVIEW)', () => {
    service.result.mockReturnValue(
      of({ ...open, status: 'UNDER_REVIEW', submitted: true, correction: 'DEFERRED' }),
    );
    const page = render();

    expect(page.canAnswer()).toBe(false);
    expect(pageText()).toContain('En corrección por el profesor');
    expect(pageText()).not.toContain('Tu nota');
  });

  it("explains a 403 as someone else's attempt", () => {
    service.view.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const page = render();

    expect(page.loadError()).toBe('Este intento no es tuyo.');
  });

  it('shows partial scores without a final grade after a deferred submission (HU33)', () => {
    service.submit.mockReturnValue(
      of({
        ...open,
        status: 'UNDER_REVIEW',
        submitted: true,
        correction: 'DEFERRED',
        items: [
          { itemVersionId: 7, pointsObtained: 25, pointsPossible: 25 },
          { itemVersionId: 8, pointsObtained: null, pointsPossible: 75 },
        ],
      }),
    );
    const page = render();
    page.submit();
    fixture.detectChanges();

    expect(pageText()).toContain('En corrección');
    expect(pageText()).toContain('Corrección parcial');
    expect(pageText()).toContain('25,00 / 25,00');
    expect(pageText()).toContain('— / 75,00');
    expect(pageText()).not.toContain('Tu nota');
    expect(pageText()).not.toContain('Incorrecta');
    expect(pageText()).not.toContain('Entregar');
    expect(page.canAnswer()).toBe(false);
  });

  it('autosaves multipleAnswers question answers with selectedIndexes in the draft (HU70 #3473)', () => {
    const multipleChoiceView = {
      contentId: 'c-2',
      questions: [
        {
          itemVersionId: 42,
          statement: 'Select all functional programming languages',
          type: 'MULTIPLE_CHOICE',
          points: 100,
          payload: {
            options: ['Haskell', 'C', 'Scala'],
            multipleAnswers: true,
          },
        },
      ],
      draft: null,
    };
    service.view.mockReturnValue(of(multipleChoiceView));
    const page = render();

    page.answer(42, { selectedIndexes: [0, 2] });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(service.saveDraft).toHaveBeenCalledWith(ATTEMPT, [
      { itemVersionId: 42, response: { selectedIndexes: [0, 2] } },
    ]);
    expect(page.saveState()).toBe('saved');
  });

  it('loads mock questions with multipleAnswers and submits in dev mode (HU70 #3473)', async () => {
    const fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', 'dev');
    fixture.detectChanges();
    TestBed.tick();
    await settleDevAttempts();
    fixture.detectChanges();
    const page = fixture.componentInstance;

    expect(page.view()?.contentId).toBe('dev-content');
    expect(page.view()?.questions[0].payload).toEqual({
      options: ['Java', 'TypeScript', 'Python', 'Go'],
      multipleAnswers: true,
    });
    expect(service.view).not.toHaveBeenCalled();

    page.answer(101, { selectedIndexes: [0, 1] });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(page.saveState()).toBe('saved');

    page.submit();
    expect(page.submitted()).toBe(true);
    expect(page.result()?.status).toBe('GRADED');
    // Two of the three statically typed languages: 2/3 of 50 points; the second question, unanswered.
    expect(page.result()?.grade).toBe(33.33);
    expect(page.result()?.items).toEqual([
      { itemVersionId: 101, pointsObtained: 33.33, pointsPossible: 50 },
      { itemVersionId: 102, pointsObtained: 0, pointsPossible: 50 },
    ]);
  });

  it('treats a test attempt id as a real attempt outside of development mode (PR #408)', async () => {
    vi.spyOn(DEV_GATE, 'isOpen').mockReturnValue(false);
    const fixture2 = TestBed.createComponent(AttemptPageComponent);
    fixture2.componentRef.setInput('attemptId', 'dev');
    fixture2.detectChanges();
    TestBed.tick();
    await settleDevAttempts();
    const page = fixture2.componentInstance;

    expect(page.dev()).toBe(false);
    expect(service.view).toHaveBeenCalledWith('dev');
    expect(page.view()?.contentId).toBe('c-1');
  });

  it("lets a test attempt go through every pet and the scene's character", async () => {
    const fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', 'dev-arcade-castle');
    fixture.detectChanges();
    TestBed.tick();
    await settleDevAttempts();
    fixture.detectChanges();
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const sprite = (): string =>
      host.querySelector<HTMLElement>('.player .sprite')?.style.backgroundImage ?? '';

    const seen: string[] = [];
    for (let i = 0; i <= PET_KINDS.length; i++) {
      seen.push(sprite());
      page.nextPet();
      fixture.detectChanges();
    }

    expect(seen.map(image => /(pets\/\w+|castle\/characters\/player)/.exec(image)?.[1])).toEqual([
      ...PET_KINDS.map(kind => `pets/${kind.toLowerCase()}`),
      'castle/characters/player',
    ]);
    expect(sprite()).toContain('pets/chicken');
  });

  it('lets a test attempt go through every scene, with its characters', async () => {
    const fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', 'dev-arcade-castle');
    fixture.detectChanges();
    TestBed.tick();
    await settleDevAttempts();
    fixture.detectChanges();
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const worlds = TestBed.inject(ChallengeWorldService);
    const scenes = Object.keys(ARCADE_SCENES);
    const firstCharacter = (): string =>
      host.querySelector<HTMLElement>('.npc .sprite')?.style.backgroundImage ?? '';

    const seen: string[] = [];
    for (let i = 0; i <= scenes.length; i++) {
      seen.push(worlds.world());
      page.nextWorld();
      fixture.detectChanges();
    }

    // Starts in the castle, visits every scene once and comes back to the castle.
    expect(new Set(seen.slice(0, -1)).size).toBe(scenes.length);
    expect(seen.at(-1)).toBe('MEDIEVAL');
    // The characters that ask are the ones of the scene it moved to.
    page.nextWorld();
    fixture.detectChanges();
    const folder = /arcade\/([\w-]+)\//.exec(
      ARCADE_SCENES[worlds.world()]!.characters[0].idle.image,
    )?.[1];
    expect(firstCharacter()).toContain(`arcade/${folder}/characters/npc-1`);
  });

  it('gives the walkway the outcome of each question once graded, for its tour back (HU74)', async () => {
    const fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', 'dev-arcade-castle');
    fixture.detectChanges();
    TestBed.tick();
    await settleDevAttempts();
    fixture.detectChanges();
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const walkway = fixture.debugElement.query(By.css('app-arcade-walkway'))
      .componentInstance as ArcadeWalkwayComponent;

    expect(walkway.outcomes()).toBeNull();

    page.answer(204, { selectedIndex: 1 });
    page.submit();
    fixture.detectChanges();

    expect(page.outcomes()).not.toBeNull();
    expect(walkway.outcomes()).toEqual(page.outcomes());
  });

  it('plays the castle test attempt in the arcade mode and starts it over (HU74)', async () => {
    const fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', 'dev-arcade-castle');
    fixture.detectChanges();
    TestBed.tick();
    await settleDevAttempts();
    fixture.detectChanges();
    const page = fixture.componentInstance;

    expect(page.arcade()).toBe(true);
    expect(TestBed.inject(ChallengeWorldService).world()).toBe('MEDIEVAL');
    expect(service.view).not.toHaveBeenCalled();

    page.answer(204, { selectedIndex: 1 });
    page.submit();
    expect(page.result()?.grade).toBe(20);

    page.restart();
    expect(page.submitted()).toBe(false);
    expect(page.answers()).toEqual({});
  });

  describe('in the arcade mode (HU74)', () => {
    const arcadeView = {
      ...view,
      presentationMode: 'ARCADE' as const,
      questions: [
        ...view.questions,
        {
          itemVersionId: 8,
          statement: 'TCP es orientado a conexión',
          type: 'TRUE_FALSE',
          points: 0,
          payload: {},
        },
      ],
    };

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

    beforeEach(() => service.view.mockReturnValue(of(arcadeView)));

    it('shows the walkway instead of the list, without the "Entregar" button (CA3)', () => {
      const page = render();

      expect(page.arcade()).toBe(true);
      expect(host().querySelector('app-arcade-walkway')).not.toBeNull();
      expect(host().querySelectorAll('.npc').length).toBe(2);
      expect(pageText()).not.toContain('Entregar');
    });

    it('saves what the student answers in a dialog', () => {
      render();
      const walkway = fixture.debugElement.query(By.css('app-arcade-walkway'));

      walkway.triggerEventHandler('answer', { itemVersionId: 8, response: { value: true } });
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

      expect(service.saveDraft).toHaveBeenCalledWith(ATTEMPT, [
        { itemVersionId: 8, response: { value: true } },
      ]);
    });

    it('submits as soon as the student confirms at the door', () => {
      service.submit.mockReturnValue(
        of({ ...open, status: 'GRADED', submitted: true, correction: 'INMEDIATA', grade: 100 }),
      );
      const page = render();
      const walkway = fixture.debugElement.query(By.css('app-arcade-walkway'));

      walkway.triggerEventHandler('exit');
      fixture.detectChanges();

      expect(service.submit).toHaveBeenCalledWith(ATTEMPT);
      expect(page.submitted()).toBe(true);
      expect(pageText()).not.toContain('Confirmar entrega');
    });

    it('saves exactly the same answers as the classic mode (CA4)', () => {
      const saved = (mode: 'ARCADE' | 'CLASSIC'): unknown => {
        service.saveDraft.mockClear();
        service.view.mockReturnValue(of({ ...arcadeView, presentationMode: mode }));
        const page = render();
        page.answer(7, { value: true });
        page.answer(8, { value: false });
        vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
        return service.saveDraft.mock.calls[0];
      };

      expect(saved('ARCADE')).toEqual(saved('CLASSIC'));
    });

    /** The result of a graded attempt with the given grade. */
    const graded = (grade: number): AttemptResult => ({
      ...open,
      status: 'GRADED',
      submitted: true,
      correction: 'IMMEDIATE',
      grade,
    });

    /** The walkway's component, the way the page's tests read it. */
    const walkwayOf = (): ArcadeWalkwayComponent =>
      fixture.debugElement.query(By.css('app-arcade-walkway'))
        .componentInstance as ArcadeWalkwayComponent;

    const originalScrollIntoView = Element.prototype.scrollIntoView;

    afterEach(() => {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    });

    it('keeps the result and the stage banner out of the way until the detail is asked (HU74)', () => {
      service.submit.mockReturnValue(of(graded(100)));
      const page = render();

      expect(host().querySelector('.arcade-detail')).toBeNull();

      page.submit();
      fixture.detectChanges();

      expect(pageText()).not.toContain('¡NIVEL COMPLETADO!');
      expect(host().querySelector('app-attempt-result')).toBeNull();
      expect(host().querySelector('app-arcade-walkway')).not.toBeNull();
      expect(host().querySelector('.arcade-detail')).toBeNull();
    });

    it('shows the detail below the walkway when it is asked, and scrolls down to it (HU74)', () => {
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      service.submit.mockReturnValue(of(graded(100)));
      const page = render();
      page.submit();
      fixture.detectChanges();
      const walkway = fixture.debugElement.query(By.css('app-arcade-walkway'));

      walkway.triggerEventHandler('detail');
      fixture.detectChanges();
      TestBed.tick();

      const detail = host().querySelector('.arcade-detail');
      expect(detail?.querySelector('app-attempt-result')).not.toBeNull();
      expect(host().querySelector('app-arcade-walkway')?.nextElementSibling).toBe(detail);
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    });

    it('shows the detail at once, without a click, when the grade is still under review (HU74)', () => {
      service.result.mockReturnValue(of({ ...open, status: 'UNDER_REVIEW', submitted: true }));
      render();

      expect(host().querySelector('.arcade-detail app-attempt-result')).not.toBeNull();
      expect(host().querySelector('app-arcade-walkway')).not.toBeNull();
    });

    it('hides the detail again when the attempt starts over (HU74)', () => {
      service.submit.mockReturnValue(of(graded(100)));
      const page = render();
      page.submit();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('app-arcade-walkway')).triggerEventHandler('detail');
      fixture.detectChanges();
      expect(host().querySelector('.arcade-detail')).not.toBeNull();

      page.restart();
      fixture.detectChanges();

      expect(page.showDetail()).toBe(false);
      expect(host().querySelector('.arcade-detail')).toBeNull();
    });

    it('gives the walkway the grade to show on its sign, once graded (HU74)', () => {
      service.submit.mockReturnValue(of(graded(60)));
      const page = render();

      expect(walkwayOf().gradeLabel()).toBeNull();

      page.submit();
      fixture.detectChanges();

      expect(walkwayOf().gradeLabel()).toBe('60,00 / 100');
    });

    it('stays classic when the backend does not send the mode', () => {
      service.view.mockReturnValue(of(view));
      const page = render();

      expect(page.arcade()).toBe(false);
      expect(host().querySelector('app-arcade-walkway')).toBeNull();
    });
  });

  it('shows the points and the grade in the scale of the content (HU71, CA5)', () => {
    service.view.mockReturnValue(of({ ...view, gradeScale: 10 }));
    service.result.mockReturnValue(
      of({
        ...open,
        status: 'GRADED',
        submitted: true,
        correction: 'IMMEDIATE',
        grade: 87.55,
        items: [{ itemVersionId: 7, pointsObtained: 87.55, pointsPossible: 100 }],
        gradeScale: 10,
      }),
    );
    render();
    fixture.detectChanges();

    expect(pageText()).toContain('10,00 pts');
    expect(pageText()).toContain('Tu nota: 8,76 / 10');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.result-row .points')
        ?.textContent?.trim(),
    ).toBe('8,76 / 10,00 pts');
  });

  describe('switching the mode and fixing the answers (HU74)', () => {
    const second = {
      itemVersionId: 8,
      statement: 'TCP es orientado a conexión',
      type: 'TRUE_FALSE',
      points: 0,
      payload: {},
    };
    const twoQuestions = [view.questions[0], second];
    const arcadeView = { ...view, presentationMode: 'ARCADE' as const, questions: twoQuestions };
    const forwardView = { ...view, navigation: 'FORWARD_ONLY' as const, questions: twoQuestions };
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const button = (label: string): HTMLElement | undefined =>
      Array.from(host().querySelectorAll<HTMLElement>('generic-button')).find(
        element => element.textContent?.trim() === label,
      );
    const press = (label: string): void => {
      button(label)?.click();
      fixture.detectChanges();
    };
    const savedMode = (): string | null => sessionStorage.getItem(`tc.attempt-mode.${ATTEMPT}`);
    const countQuestions = (): number =>
      host().querySelectorAll('app-theory-question-answer').length;

    beforeEach(() => sessionStorage.clear());
    afterEach(() => {
      sessionStorage.clear();
      vi.restoreAllMocks();
    });

    it('leaves the arcade for the list and back, and remembers it when the page reloads', () => {
      service.view.mockReturnValue(of(arcadeView));
      let page = render();
      expect(page.arcade()).toBe(true);

      press('Jugar en modo clásico');
      expect(page.arcade()).toBe(false);
      expect(host().querySelector('app-arcade-walkway')).toBeNull();
      expect(savedMode()).toBe('CLASSIC');

      page = render();
      expect(page.arcade()).toBe(false);

      press('Volver al arcade');
      expect(page.arcade()).toBe(true);
      expect(savedMode()).toBeNull();
    });

    it('saves the pending answers before switching, and keeps them in both modes', () => {
      service.view.mockReturnValue(of(arcadeView));
      const page = render();

      page.answer(7, { value: true });
      press('Jugar en modo clásico');

      expect(service.saveDraft).toHaveBeenCalledWith(ATTEMPT, [
        { itemVersionId: 7, response: { value: true } },
      ]);
      expect(page.answers()).toEqual({ 7: { value: true } });
    });

    it('still switches when the storage is blocked', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('denied');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('denied');
      });
      service.view.mockReturnValue(of(arcadeView));
      const page = render();

      press('Jugar en modo clásico');

      expect(page.arcade()).toBe(false);
    });

    it('offers no switch for a classic content, nor once the attempt was submitted', () => {
      service.view.mockReturnValue(of(view));
      render();
      expect(button('Jugar en modo clásico')).toBeUndefined();
      expect(button('Volver al arcade')).toBeUndefined();

      service.view.mockReturnValue(of(arcadeView));
      service.result.mockReturnValue(
        of({ ...open, status: 'UNDER_REVIEW', submitted: true, correction: 'DEFERRED', items: [] }),
      );
      render();
      expect(button('Jugar en modo clásico')).toBeUndefined();
    });

    it('in FREE sends every answer at once, with no fixed questions or next button', () => {
      service.view.mockReturnValue(
        of({ ...view, navigation: 'FREE' as const, questions: twoQuestions }),
      );
      const page = render();

      page.answer(7, { value: true });
      page.answer(8, { value: false });
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

      expect(service.saveDraft.mock.lastCall).toEqual([
        ATTEMPT,
        [
          { itemVersionId: 7, response: { value: true } },
          { itemVersionId: 8, response: { value: false } },
        ],
      ]);
      expect(countQuestions()).toBe(2);
      expect(button('Siguiente')).toBeUndefined();
    });

    it('in FORWARD_ONLY sends an answer only once the student moves on, and then fixes it', () => {
      service.view.mockReturnValue(of(forwardView));
      const page = render();

      page.answer(7, { value: true });
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
      expect(service.saveDraft.mock.lastCall).toEqual([ATTEMPT, []]);

      press('Siguiente');
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
      expect(service.saveDraft.mock.lastCall).toEqual([
        ATTEMPT,
        [{ itemVersionId: 7, response: { value: true } }],
      ]);
      expect(page.isFixed(7)).toBe(true);

      page.answer(7, { value: false });
      expect(page.answers()[7]).toEqual({ value: true });
    });

    it('in FORWARD_ONLY shows one question at a time, with no way back', () => {
      service.view.mockReturnValue(of(forwardView));
      const page = render();
      expect(countQuestions()).toBe(1);
      expect(pageText()).not.toContain('Anterior');

      press('Siguiente');

      expect(countQuestions()).toBe(2);
      expect(page.canMoveOn()).toBe(false);
      expect(button('Siguiente')).toBeUndefined();
      expect(pageText()).toContain('Este cuestionario es de solo avanzar');
    });

    it('in FORWARD_ONLY starts on the first question not fixed, from the saved draft', () => {
      service.view.mockReturnValue(
        of({
          ...forwardView,
          draft: {
            answers: [{ itemVersionId: 7, response: { value: true } }],
            savedAt: '2026-09-26T15:00:00Z',
          },
        }),
      );
      const page = render();

      expect(page.isFixed(7)).toBe(true);
      expect(countQuestions()).toBe(2);
      expect(button('Siguiente')).toBeUndefined();
    });

    it('in FORWARD_ONLY submits every answer, fixing them before the last save', () => {
      service.view.mockReturnValue(of(forwardView));
      service.submit.mockReturnValue(
        of({ ...open, status: 'UNDER_REVIEW', submitted: true, correction: 'DEFERRED', items: [] }),
      );
      const page = render();

      page.answer(7, { value: true });
      page.answer(8, { value: false });
      page.submit();

      expect(service.saveDraft.mock.lastCall).toEqual([
        ATTEMPT,
        [
          { itemVersionId: 7, response: { value: true } },
          { itemVersionId: 8, response: { value: false } },
        ],
      ]);
      expect(service.submit).toHaveBeenCalledWith(ATTEMPT);
    });

    it('in FORWARD_ONLY shows the error the back gives when it refuses a save', () => {
      service.view.mockReturnValue(of(forwardView));
      service.saveDraft.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'La respuesta ya estaba fijada.' },
            }),
        ),
      );
      const page = render();

      page.answer(7, { value: true });
      press('Siguiente');
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
      fixture.detectChanges();

      expect(page.saveError()).toBe('La respuesta ya estaba fijada.');
      expect(pageText()).toContain('La respuesta ya estaba fijada.');
    });

    it('gives the walkway the fixed questions when the student comes back to it (HU74)', () => {
      service.view.mockReturnValue(of({ ...arcadeView, navigation: 'FORWARD_ONLY' as const }));
      const page = render();
      const walkway = (): ArcadeWalkwayComponent =>
        fixture.debugElement.query(By.directive(ArcadeWalkwayComponent))
          .componentInstance as ArcadeWalkwayComponent;

      walkway().committed.emit(0);
      fixture.detectChanges();
      expect(walkway().lockedQuestions()).toEqual(new Set([0]));

      press('Jugar en modo clásico');
      press('Volver al arcade');

      expect(page.arcade()).toBe(true);
      expect(walkway().lockedQuestions()).toEqual(new Set([0]));
    });

    it('in FORWARD_ONLY fixes what the walkway locks, and ignores changes to it', () => {
      service.view.mockReturnValue(of({ ...arcadeView, navigation: 'FORWARD_ONLY' as const }));
      const page = render();
      const walkway = fixture.debugElement.query(By.directive(ArcadeWalkwayComponent))
        .componentInstance as ArcadeWalkwayComponent;

      page.answer(7, { value: true });
      walkway.committed.emit(0);
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
      page.answer(7, { value: false });
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

      expect(page.isFixed(7)).toBe(true);
      expect(service.saveDraft.mock.lastCall).toEqual([
        ATTEMPT,
        [{ itemVersionId: 7, response: { value: true } }],
      ]);
    });
  });
});
