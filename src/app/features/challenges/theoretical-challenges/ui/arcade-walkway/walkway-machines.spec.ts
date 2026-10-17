import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { StudentQuestion } from '../../data-access/student-attempt.models';
import { CalculatorPadComponent } from '../arcade-mechanics/calculator-pad/calculator-pad.component';
import { ParchmentPadComponent } from '../arcade-mechanics/parchment-pad/parchment-pad.component';
import { TypewriterPadComponent } from '../arcade-mechanics/typewriter-pad/typewriter-pad.component';
import { sceneArt, SceneArt } from './arcade-scenes';
import {
  ArcadeWalkwayComponent,
  MACHINE_CLOSE_MS,
  TALK_RANGE,
  WalkwayNavigation,
} from './arcade-walkway.component';
import { stationOf } from './walkway-stations';

/** The meadow without the extras, as the walkway's own tests play on. */
const FLAT_SCENE: SceneArt = {
  ...sceneArt('MEADOW'),
  door: null,
  props: undefined,
  terrain: undefined,
  finale: undefined,
  sign: { ...sceneArt('MEADOW').sign, art: undefined },
};

const questions: StudentQuestion[] = [
  {
    itemVersionId: 31,
    statement: '¿Cuánto es 25 por 0,5?',
    type: 'NUMERIC',
    points: 0,
    payload: {},
  },
  {
    itemVersionId: 32,
    statement: '¿Complejidad de buscar en una lista?',
    type: 'SHORT_ANSWER',
    points: 0,
    payload: {},
  },
  {
    itemVersionId: 33,
    statement: 'Explicá qué es una clase abstracta.',
    type: 'OPEN_ANSWER',
    points: 0,
    payload: {},
  },
];

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
});

afterEach(() => vi.useRealTimers());

describe('walkway machines (typewriter and calculator)', () => {
  describe('stationOf', () => {
    it('gives a calculator to a NUMERIC question', () => {
      expect(stationOf(questions[0])).toEqual({
        mechanic: 'CALCULATOR',
        spots: [{ kind: 'calculator' }],
      });
    });

    it('gives a typewriter to a SHORT_ANSWER question, as a station of its own', () => {
      expect(stationOf(questions[1])).toEqual({
        mechanic: 'TYPEWRITER',
        spots: [{ kind: 'typewriter' }],
      });
    });

    it('gives a lectern to an OPEN_ANSWER question, as a station of its own', () => {
      expect(stationOf(questions[2])).toEqual({
        mechanic: 'LECTERN',
        spots: [{ kind: 'lectern' }],
      });
    });
  });

  describe('in the walkway', () => {
    let fixture: ComponentFixture<ArcadeWalkwayComponent>;
    let walkway: ArcadeWalkwayComponent;

    const render = (
      navigation: WalkwayNavigation = 'FREE',
      answers: Record<number, unknown> = {},
      scene: SceneArt = { ...FLAT_SCENE, machineSkin: 'wood' },
    ): HTMLElement => {
      fixture = TestBed.createComponent(ArcadeWalkwayComponent);
      fixture.componentRef.setInput('questions', questions);
      fixture.componentRef.setInput('answers', answers);
      fixture.componentRef.setInput('navigation', navigation);
      fixture.componentRef.setInput('sceneOverride', scene);
      fixture.detectChanges();
      walkway = fixture.componentInstance;
      return fixture.nativeElement as HTMLElement;
    };

    /** Puts the player in front of the machine of a question. */
    const standAtMachine = (index: number): void => {
      walkway.playerX.set(walkway.spotX(index, 0));
      fixture.detectChanges();
    };

    /** The pad on screen, read through its component, or null when none is open. */
    const padOf = <T>(type: new (...args: never[]) => T): T | null => {
      const found = fixture.debugElement.query(By.directive(type as never));
      return found ? (found.componentInstance as T) : null;
    };

    it('puts a desk after the character of each NUMERIC and SHORT_ANSWER question only', () => {
      const host = render();

      expect(host.querySelectorAll('.desk.calculator').length).toBe(1);
      expect(host.querySelectorAll('.desk.typewriter').length).toBe(1);
      expect(host.querySelectorAll('.desk').length).toBe(2);
    });

    it('puts a lectern after the character of an OPEN_ANSWER question', () => {
      const host = render();

      expect(host.querySelectorAll('.lectern').length).toBe(1);
    });

    it('shows the prompt of each machine when the player is at it', () => {
      render();

      standAtMachine(0);
      expect(walkway.promptLabel()).toBe('E: usar la calculadora');

      standAtMachine(1);
      expect(walkway.promptLabel()).toBe('E: usar la máquina de escribir');

      standAtMachine(2);
      expect(walkway.promptLabel()).toBe('E: escribir en el atril');
    });

    it('shows the question once: nothing near the machine, the sign after E on its character (H4)', () => {
      const host = render();

      for (const index of [0, 1, 2]) {
        walkway.playerX.set(walkway.npcX(index));
        fixture.detectChanges();
        expect(host.querySelector('.question-sign')).toBeNull();
        walkway.onKeyDown(new KeyboardEvent('keydown', { key: 'e' }));
        fixture.detectChanges();

        expect(host.querySelector('.question-sign')?.textContent).toContain(
          questions[index].statement,
        );
        walkway.onKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }));
        fixture.detectChanges();
        standAtMachine(index);
        expect(host.querySelector('.question-sign')).toBeNull();
      }
    });

    it('opens the calculator on E next to it, and the typewriter on the next question', () => {
      render();

      standAtMachine(0);
      walkway.onKeyDown(new KeyboardEvent('keydown', { key: 'e' }));
      fixture.detectChanges();
      expect(padOf(CalculatorPadComponent)).not.toBeNull();
      expect(padOf(TypewriterPadComponent)).toBeNull();

      walkway.closeMachine();
      fixture.detectChanges();
      standAtMachine(1);
      walkway.interact();
      fixture.detectChanges();
      expect(padOf(TypewriterPadComponent)).not.toBeNull();
      expect(padOf(CalculatorPadComponent)).toBeNull();
    });

    it('freezes the walk while the machine is open', () => {
      render();
      standAtMachine(0);
      walkway.interact();
      fixture.detectChanges();

      walkway.onKeyDown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));

      expect(walkway.direction()).toBe(0);
      expect(walkway.busy()).toBe(true);
    });

    it('answers a NUMERIC question with its value, in the dialog shape', () => {
      vi.useFakeTimers();
      render();
      const answered = vi.fn();
      walkway.answer.subscribe(answered);
      standAtMachine(0);
      walkway.interact();
      fixture.detectChanges();

      padOf(CalculatorPadComponent)!.confirm.emit(12.5);
      fixture.detectChanges();

      expect(answered).toHaveBeenCalledWith({ itemVersionId: 31, response: { value: 12.5 } });
      // The pad stays a second, with the "sent" mark over it, and then closes by itself.
      expect(padOf(CalculatorPadComponent)).not.toBeNull();
      vi.advanceTimersByTime(MACHINE_CLOSE_MS);
      fixture.detectChanges();
      expect(padOf(CalculatorPadComponent)).toBeNull();
      expect(walkway.busy()).toBe(false);
    });

    it('replaces "Seguir caminando" with "Entregar", which sends the pad and closes it (4.6)', () => {
      vi.useFakeTimers();
      const host = render();
      const answered = vi.fn();
      walkway.answer.subscribe(answered);
      standAtMachine(1);
      walkway.interact();
      fixture.detectChanges();
      const tools = host.querySelector('.machine-tools')!;
      expect(tools.textContent).not.toContain('Seguir caminando');
      const input = host.querySelector<HTMLInputElement>('app-typewriter-pad input')!;
      for (const ch of 'O(n)') {
        input.dispatchEvent(
          new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }),
        );
      }

      const deliver = Array.from(tools.querySelectorAll('button')).find(button =>
        button.textContent?.includes('Entregar'),
      );
      deliver!.click();
      fixture.detectChanges();

      expect(answered).toHaveBeenCalledWith({ itemVersionId: 32, response: { answer: 'O(n)' } });
      vi.advanceTimersByTime(MACHINE_CLOSE_MS);
      fixture.detectChanges();
      expect(padOf(TypewriterPadComponent)).toBeNull();
    });

    it('shows the "sent" mark for a moment once an answer leaves a machine (4.6)', () => {
      vi.useFakeTimers();
      try {
        const host = render();
        standAtMachine(0);
        walkway.interact();
        fixture.detectChanges();
        expect(host.querySelector('.sent-mark app-sent-check')).toBeNull();

        padOf(CalculatorPadComponent)!.confirm.emit(12.5);
        fixture.detectChanges();
        expect(host.querySelector('.sent-mark app-sent-check')).not.toBeNull();

        vi.advanceTimersByTime(1200);
        fixture.detectChanges();
        expect(host.querySelector('.sent-mark app-sent-check')).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('answers a SHORT_ANSWER question with its answer, in the dialog shape', () => {
      render();
      const answered = vi.fn();
      walkway.answer.subscribe(answered);
      standAtMachine(1);
      walkway.interact();
      fixture.detectChanges();

      padOf(TypewriterPadComponent)!.confirm.emit('O(n)');
      fixture.detectChanges();

      expect(answered).toHaveBeenCalledWith({ itemVersionId: 32, response: { answer: 'O(n)' } });
    });

    it('answers an OPEN_ANSWER question with the text sealed on the lectern, in the dialog shape', () => {
      vi.useFakeTimers();
      render();
      const answered = vi.fn();
      walkway.answer.subscribe(answered);
      standAtMachine(2);
      walkway.interact();
      fixture.detectChanges();
      expect(padOf(ParchmentPadComponent)).not.toBeNull();
      expect(padOf(TypewriterPadComponent)).toBeNull();

      padOf(ParchmentPadComponent)!.confirm.emit('Es una clase que no se puede instanciar.');
      fixture.detectChanges();

      expect(answered).toHaveBeenCalledWith({
        itemVersionId: 33,
        response: { answer: 'Es una clase que no se puede instanciar.' },
      });
      vi.advanceTimersByTime(MACHINE_CLOSE_MS);
      fixture.detectChanges();
      expect(padOf(ParchmentPadComponent)).toBeNull();
      expect(walkway.busy()).toBe(false);
    });

    it('ignores a second send while the machine is about to close, and Escape closes it at once', () => {
      vi.useFakeTimers();
      render();
      const answered = vi.fn();
      walkway.answer.subscribe(answered);
      standAtMachine(0);
      walkway.interact();
      fixture.detectChanges();

      walkway.confirmCalculator(1);
      walkway.confirmCalculator(2);

      expect(answered).toHaveBeenCalledTimes(1);
      walkway.closeMachine();
      fixture.detectChanges();
      expect(padOf(CalculatorPadComponent)).toBeNull();
    });

    it('writes the saved answer of an OPEN_ANSWER question on the lectern when it reopens', () => {
      render('FREE', { 33: { answer: 'guardada' } });
      standAtMachine(2);
      walkway.interact();
      fixture.detectChanges();

      expect(padOf(ParchmentPadComponent)!.value()).toBe('guardada');
    });

    it('closes the machine without answering', () => {
      render();
      const answered = vi.fn();
      walkway.answer.subscribe(answered);
      standAtMachine(0);
      walkway.interact();
      fixture.detectChanges();

      padOf(CalculatorPadComponent)!.dismissed.emit();
      fixture.detectChanges();

      expect(answered).not.toHaveBeenCalled();
      expect(padOf(CalculatorPadComponent)).toBeNull();
    });

    it('opens a machine already answered in FORWARD_ONLY locked, with its answer', () => {
      render('FORWARD_ONLY', { 31: { value: 3 } });
      standAtMachine(0);
      walkway.interact();
      fixture.detectChanges();

      const pad = padOf(CalculatorPadComponent)!;
      expect(pad.locked()).toBe(true);
      expect(pad.value()).toBe('3');
    });

    it('takes the case of the machines from the scene', () => {
      render('FREE', {}, { ...FLAT_SCENE, machineSkin: 'chrome' });
      standAtMachine(1);
      walkway.interact();
      fixture.detectChanges();

      expect(padOf(TypewriterPadComponent)!.skin()).toBe('chrome');
    });

    it('defaults the case to classic when the scene sets none', () => {
      render('FREE', {}, FLAT_SCENE);
      standAtMachine(0);
      walkway.interact();
      fixture.detectChanges();

      expect(padOf(CalculatorPadComponent)!.skin()).toBe('classic');
    });

    it('draws the sealed lectern with its -answered picture, in the scene case', () => {
      const host = render('FREE', { 33: { answer: 'sellada' } });

      const lectern = host.querySelector<HTMLElement>('.lectern')!;
      expect(lectern.style.backgroundImage).toContain(
        'mechanics/lectern/wood/lectern-answered.png',
      );
    });

    it('draws the answered desk with its -done picture, in the scene case', () => {
      const host = render('FREE', { 32: { answer: 'O(n)' } });

      const desk = host.querySelector<HTMLElement>('.desk.typewriter')!;
      expect(desk.style.backgroundImage).toContain('mechanics/desk/wood/desk-typewriter-done.png');
    });
  });
});

describe('walkway cloze (the blanks of a text, one station each)', () => {
  /** Two blanks: a choice of two doors, then a typewriter. Spots 0 and 1 are the doors. */
  const cloze: StudentQuestion = {
    itemVersionId: 41,
    statement: 'Completá los huecos sobre Java.',
    type: 'CLOZE',
    points: 0,
    payload: {
      text: 'Java corre sobre la ___ y lo creó ___.',
      blanks: [
        { type: 'MULTIPLE_CHOICE', payload: { options: ['JVM', 'CLR'] } },
        { type: 'SHORT_ANSWER', payload: {} },
      ],
    },
  };

  /** A true or false, then a calculator: the calculator must open with its own blank's value. */
  const numbers: StudentQuestion = {
    itemVersionId: 42,
    statement: '___ y ___',
    type: 'CLOZE',
    points: 0,
    payload: {
      text: '___ y ___',
      blanks: [
        { type: 'TRUE_FALSE', payload: {} },
        { type: 'NUMERIC', payload: {} },
      ],
    },
  };

  let fixture: ComponentFixture<ArcadeWalkwayComponent>;
  let walkway: ArcadeWalkwayComponent;

  const render = (
    question: StudentQuestion = cloze,
    navigation: WalkwayNavigation = 'FREE',
    answers: Record<number, unknown> = {},
  ): HTMLElement => {
    fixture = TestBed.createComponent(ArcadeWalkwayComponent);
    fixture.componentRef.setInput('questions', [question]);
    fixture.componentRef.setInput('answers', answers);
    fixture.componentRef.setInput('navigation', navigation);
    fixture.componentRef.setInput('sceneOverride', FLAT_SCENE);
    fixture.detectChanges();
    walkway = fixture.componentInstance;
    return fixture.nativeElement as HTMLElement;
  };

  /** Puts the player at a spot of the question, from 0, and uses it. */
  const useSpot = (spot: number): void => {
    walkway.playerX.set(walkway.spotX(0, spot));
    fixture.detectChanges();
    walkway.interact();
    fixture.detectChanges();
  };

  /** The pad on screen, read through its component, or null when none is open. */
  const padOf = <T>(type: new (...args: never[]) => T): T | null => {
    const found = fixture.debugElement.query(By.directive(type as never));
    return found ? (found.componentInstance as T) : null;
  };

  it('answers the blank of a door, keeping the other blanks', () => {
    render();
    const answered = vi.fn();
    walkway.answer.subscribe(answered);

    useSpot(1);

    expect(answered).toHaveBeenCalledWith({
      itemVersionId: 41,
      response: { blanks: [{ index: 0, response: { selectedIndex: 1 } }] },
    });
  });

  it('answers the blank of a typewriter with the rest of the answer kept', () => {
    render(cloze, 'FREE', { 41: { blanks: [{ index: 0, response: { selectedIndex: 0 } }] } });
    const answered = vi.fn();
    walkway.answer.subscribe(answered);

    useSpot(2);
    padOf(TypewriterPadComponent)!.confirm.emit('O(n)');
    fixture.detectChanges();

    expect(answered).toHaveBeenCalledWith({
      itemVersionId: 41,
      response: {
        blanks: [
          { index: 0, response: { selectedIndex: 0 } },
          { index: 1, response: { answer: 'O(n)' } },
        ],
      },
    });
  });

  it('opens a calculator with the value of its own blank', () => {
    render(numbers, 'FREE', {
      42: {
        blanks: [
          { index: 0, response: { value: true } },
          { index: 1, response: { value: 2.5 } },
        ],
      },
    });

    useSpot(2);

    expect(padOf(CalculatorPadComponent)!.value()).toBe('2.5');
  });

  it('fixes a FORWARD_ONLY question only when every blank is answered', () => {
    render(cloze, 'FORWARD_ONLY');
    const committed = vi.fn();
    walkway.committed.subscribe(committed);

    useSpot(0);
    expect(committed).not.toHaveBeenCalled();

    fixture.componentRef.setInput('answers', {
      41: { blanks: [{ index: 0, response: { selectedIndex: 0 } }] },
    });
    fixture.detectChanges();
    useSpot(2);
    expect(padOf(TypewriterPadComponent)!.locked()).toBe(false);

    padOf(TypewriterPadComponent)!.confirm.emit('O(n)');
    expect(committed).toHaveBeenCalledTimes(1);
    expect(committed).toHaveBeenCalledWith(0);
  });

  it('shows the sentence on the sign, with the answers given and ___ for the blanks left', () => {
    const host = render(cloze, 'FREE', {
      41: { blanks: [{ index: 0, response: { selectedIndex: 1 } }] },
    });
    walkway.playerX.set(walkway.npcX(0) - TALK_RANGE / 2);
    fixture.detectChanges();
    walkway.interact();
    walkway.playerX.set(walkway.spotX(0, 0));
    fixture.detectChanges();

    const sign = host.querySelector<HTMLElement>('.question-sign')!;
    expect(sign.textContent.replace(/\s+/g, ' ')).toContain(
      'Java corre sobre la CLR y lo creó ___.',
    );
  });

  it('puts one "Hueco N" tag per blank, over its first door or its machine (H4)', () => {
    const host = render();

    const tags = Array.from(host.querySelectorAll('.gap-tag'), tag => tag.textContent.trim());
    expect(tags).toEqual(['Hueco 1', 'Hueco 2']);
  });

  it('keeps the hint over the player under the question sign (H4)', () => {
    render();

    const bottom = walkway.promptBottom();
    expect(bottom.startsWith('min(')).toBe(true);
    expect(bottom.endsWith(', 46cqh)')).toBe(true);
  });
});
