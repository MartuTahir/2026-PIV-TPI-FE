import { HttpErrorResponse } from '@angular/common/http';
import { Signal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideMarketHeaderTesting } from '../../../../testing/market-header.testing';
import {
  GoalContributionResponse,
  GoalStudentView,
} from '../../data-access/course-goals-student.models';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseWallet } from '../../data-access/market-header-data.service';
import { GoalDetailStudentPageComponent } from './goal-detail-student-page.component';

const baseGoal: GoalStudentView = {
  goalId: 10,
  title: 'Escudo para el parcial',
  description: 'Juntamos monedas entre todos',
  status: 'OPEN',
  benefitType: 'ITEM',
  rewardItem: {
    templateId: 'shield',
    customName: 'Escudo dorado',
    itemType: 'SHIELD',
    configuration: { charges: 3 },
    customDescription: 'Protege contra una entrega tardía',
  },
  contributionMode: 'FREE',
  minContribution: 10,
  maxPerStudent: 200,
  fixedAmount: null,
  onFailure: 'REFUND',
  targetAmount: 1000,
  confirmedAmount: 400,
  progressPercent: 40,
  contributorsCount: 4,
  closesAt: '2026-11-20T12:00:00',
  remainingSeconds: 7200,
  myContribution: {
    confirmedAmount: 50,
    pendingAmount: 20,
    status: 'INCREASE_REQUESTED',
    remainingAllowance: 130,
  },
};

describe('GoalDetailStudentPageComponent', () => {
  let fixture: ComponentFixture<GoalDetailStudentPageComponent>;

  const value = signal<GoalStudentView | undefined>(baseGoal);
  const loading = signal(false);
  const hasValue = signal(true);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();
  const wallet = signal<CourseWallet | null | undefined>(undefined);
  let contributions: Subject<GoalContributionResponse>[] = [];
  const contribute = vi.fn(() => {
    const response = new Subject<GoalContributionResponse>();
    contributions.push(response);
    return response;
  });

  const native = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => native().textContent ?? '';
  const show = (patch: Partial<GoalStudentView>): void => {
    value.set({ ...baseGoal, ...patch });
    fixture.detectChanges();
  };

  beforeEach(async () => {
    value.set(baseGoal);
    loading.set(false);
    hasValue.set(true);
    error.set(undefined);
    wallet.set(undefined);
    reload.mockClear();
    contribute.mockClear();
    contributions = [];

    await TestBed.configureTestingModule({
      imports: [GoalDetailStudentPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        provideMarketHeaderTesting(wallet, vi.fn()),
        {
          provide: CourseGoalsStudentService,
          useValue: {
            get: vi.fn().mockReturnValue({ value, isLoading: loading, hasValue, error, reload }),
            contribute,
          },
        },
        {
          provide: CourseMarketContextService,
          useValue: {
            courseName: (): Signal<string> => signal('Programación IV'),
            canSeeOwnInventory: signal(true),
            courseClosed: (): Signal<boolean> => signal(false),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalDetailStudentPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    fixture.componentRef.setInput('goalId', '10');
    fixture.detectChanges();
  });

  it('shows the benefit, the confirmed progress and the time left', () => {
    expect(native().querySelector('.page-title')?.textContent).toContain('Escudo para el parcial');
    expect(text()).toContain('Escudo dorado');
    expect(text()).toContain('3 cargas');
    expect(text()).toContain('400 de 1.000 monedas');
    expect(text()).toContain('40%');
    expect(text()).toContain('4 aportantes');
    expect(text()).toContain('quedan 2 horas');
  });

  it('lists the contribution rules of a free goal', () => {
    const rules = Array.from(native().querySelectorAll('.rules li')).map(li => li.textContent);
    expect(rules.join('|')).toContain('Monto libre');
    expect(rules.join('|')).toContain('al menos 10 monedas');
    expect(rules.join('|')).toContain('hasta 200 monedas en total');
    expect(rules.join('|')).toContain('Los aportes no se pueden retirar');
    expect(rules.join('|')).toContain('te devolvemos las monedas');
  });

  it('warns about the loss and its date on a forfeit goal', () => {
    show({ onFailure: 'FORFEIT' });
    expect(text()).toContain('perdés las monedas que aportaste');
    expect(text()).toContain('2026');
  });

  it('describes the fixed quota', () => {
    show({
      contributionMode: 'FIXED',
      fixedAmount: 50,
      minContribution: null,
      maxPerStudent: null,
    });
    expect(text()).toContain('cada alumno aporta 50 monedas, una sola vez');
  });

  it('shows the coins in flight in place of the confirmed ones, and the allowance', () => {
    const stats = Array.from(native().querySelectorAll('generic-stat')).map(s => s.textContent);
    expect(stats).toHaveLength(2);
    expect(stats[0]).toContain('En proceso');
    expect(stats[0]).toContain('20 monedas');
    expect(stats[1]).toContain('130 monedas');
  });

  it('shows the confirmed coins when nothing is in flight', () => {
    show({ myContribution: { ...baseGoal.myContribution, pendingAmount: 0 } });
    const stats = Array.from(native().querySelectorAll('generic-stat')).map(s => s.textContent);
    expect(stats).toHaveLength(2);
    expect(stats[0]).toContain('Confirmado');
    expect(stats[0]).toContain('50 monedas');
  });

  it('shows the allowance even without a per-student cap', () => {
    show({
      maxPerStudent: null,
      myContribution: { ...baseGoal.myContribution, remainingAllowance: 600 },
    });
    expect(text()).toContain('600 monedas');
    expect(text()).not.toContain('Sin límite');
  });

  it('explains why the student cannot contribute more', () => {
    show({
      contributionMode: 'FIXED',
      fixedAmount: 50,
      myContribution: {
        confirmedAmount: 50,
        pendingAmount: 0,
        status: 'HELD',
        remainingAllowance: 0,
      },
    });
    expect(text()).toContain('Ya pagaste tu cuota.');
  });

  it('never shows the contributors roster (D16)', () => {
    expect(native().querySelector('generic-table, table')).toBeNull();
  });

  it('tells a contributor of a funded item goal that they get the item', () => {
    show({
      status: 'FUNDED',
      progressPercent: 100,
      remainingSeconds: 0,
      myContribution: {
        confirmedAmount: 70,
        pendingAmount: 0,
        status: 'CHARGED',
        remainingAllowance: 0,
      },
    });
    expect(text()).toContain('¡Meta cumplida!');
    expect(text()).toContain('el ítem se acredita en tu inventario');
  });

  it('tells a non contributor that the item is only for contributors', () => {
    show({
      status: 'FUNDED',
      remainingSeconds: 0,
      myContribution: { confirmedAmount: 0, pendingAmount: 0, status: null, remainingAllowance: 0 },
    });
    expect(text()).toContain('El ítem es solo para quienes aportaron.');
  });

  it('names the external benefit of a funded goal', () => {
    show({
      status: 'FUNDED',
      benefitType: 'EXTERNAL',
      rewardItem: null,
      externalBenefit: { title: 'Clase de consulta', description: 'Antes del parcial' },
    });
    expect(text()).toContain('Clase de consulta');
    expect(text()).toContain('va a coordinar la entrega de «Clase de consulta»');
  });

  it('draws a long title smaller, keeping all of it', () => {
    const longTitle = 'Escudo para el parcial integrador '.repeat(3).trim();
    show({ title: longTitle });
    const title = native().querySelector('.page-title');
    expect(title?.textContent.trim()).toBe(longTitle);
    expect(title?.classList).toContain('is-long');
  });

  it('keeps the page heading size for a short title', () => {
    show({});
    expect(native().querySelector('.page-title')?.classList).not.toContain('is-long');
  });

  it('tells a contributor of a failed refund goal that the coins came back', () => {
    show({
      status: 'FAILED',
      myContribution: {
        confirmedAmount: 0,
        pendingAmount: 0,
        status: 'RELEASED',
        remainingAllowance: 0,
      },
    });
    expect(text()).toContain('La meta no llegó al monto');
    expect(text()).toContain('Te devolvimos las monedas que aportaste.');
  });

  it('tells a contributor of a failed forfeit goal that the coins were lost', () => {
    show({
      status: 'FAILED',
      onFailure: 'FORFEIT',
      myContribution: {
        confirmedAmount: 50,
        pendingAmount: 0,
        status: 'CHARGED',
        remainingAllowance: 0,
      },
    });
    expect(text()).toContain('perdiste las monedas que aportaste');
  });

  it('explains a cancelled goal', () => {
    show({ status: 'CANCELLED' });
    expect(text()).toContain('Meta cancelada');
    expect(text()).toContain('te devolvimos las monedas que aportaste');
  });

  it('explains a goal that is being charged', () => {
    show({ status: 'SETTLING', remainingSeconds: 0 });
    expect(text()).toContain('Estamos confirmando el cobro');
    expect(native().querySelectorAll('generic-stat')).toHaveLength(1);
  });

  it('shows skeletons while loading', () => {
    loading.set(true);
    hasValue.set(false);
    value.set(undefined);
    fixture.detectChanges();
    expect(native().querySelector('generic-skeleton')).not.toBeNull();
  });

  it('shows a not found state for goal-not-found', () => {
    error.set(
      new HttpErrorResponse({
        status: 404,
        error: { type: 'https://tpi.example/problems/goal-not-found', status: 404 },
      }),
    );
    fixture.detectChanges();
    expect(text()).toContain('No encontramos esta meta');
  });

  it('keeps the goal on screen when a reload fails while a contribution is followed', () => {
    error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();

    expect(text()).toContain(baseGoal.title);
    expect(text()).not.toContain('No pudimos cargar la meta');
    expect(fixture.componentInstance.goal()?.goalId).toBe(baseGoal.goalId);
  });

  it('says the goal may be out of date and offers a retry when a reload fails', () => {
    error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();

    const retry = Array.from(
      native().querySelectorAll<HTMLButtonElement>('generic-callout generic-button button'),
    ).find(button => button.textContent?.includes('Reintentar'));

    expect(text()).toContain('No pudimos actualizar la meta');
    expect(text()).toContain(baseGoal.title);
    retry?.click();
    expect(reload).toHaveBeenCalled();
  });

  it('shows no out-of-date notice while the goal reloads without error', () => {
    fixture.detectChanges();

    expect(text()).not.toContain('No pudimos actualizar la meta');
  });

  it('goes back to showing the goal once the reload answers again', () => {
    error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    error.set(undefined);
    show({ confirmedAmount: 700 });

    expect(fixture.componentInstance.goal()?.confirmedAmount).toBe(700);
  });

  it('shows other errors with a retry button when the first load fails', () => {
    fixture.destroy();
    hasValue.set(false);
    value.set(undefined);
    error.set(new HttpErrorResponse({ status: 500 }));
    fixture = TestBed.createComponent(GoalDetailStudentPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    fixture.componentRef.setInput('goalId', '10');
    fixture.detectChanges();
    expect(text()).toContain('No pudimos cargar la meta');
    native().querySelector<HTMLButtonElement>('generic-callout generic-button button')?.click();
    expect(reload).toHaveBeenCalled();
  });
  describe('contribution (Taiga #9568, #9569)', () => {
    afterEach(() => fixture.destroy());

    const type = (value: string): void => {
      const input = native().querySelector<HTMLInputElement>('app-goal-contribution-form input');
      if (!input) throw new Error('no amount field');
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const submit = (): void => {
      native()
        .querySelector<HTMLButtonElement>('app-goal-contribution-form generic-button button')
        ?.click();
      fixture.detectChanges();
    };
    const dialog = (): HTMLElement | null => native().querySelector('[role="alertdialog"]');
    const openGoal = { myContribution: { ...baseGoal.myContribution, pendingAmount: 0 } };

    it('offers the contribution field only on an open goal', () => {
      show(openGoal);
      expect(native().querySelector('app-goal-contribution-form')).not.toBeNull();
      show({ ...openGoal, status: 'FUNDED' });
      expect(native().querySelector('app-goal-contribution-form')).toBeNull();
    });

    describe('available balance (Task-11814)', () => {
      const wide = {
        maxPerStudent: 150,
        myContribution: { ...openGoal.myContribution, remainingAllowance: 150 },
      };

      it('passes the balance of the header to the form', () => {
        wallet.set({ available: 94, reserved: 0 });
        show(wide);
        expect(text()).toContain('Podés aportar hasta 94 monedas.');
        type('200');
        expect(
          native().querySelector<HTMLInputElement>('app-goal-contribution-form input')?.value,
        ).toBe('94');
      });

      it('blocks the contribution when the header shows no coins', () => {
        wallet.set({ available: 0, reserved: 20 });
        show(wide);
        expect(native().querySelector('app-goal-contribution-form input')).toBeNull();
        expect(text()).toContain('No tenés monedas suficientes para aportar a esta meta.');
      });

      it('does not limit by balance while the header has not loaded it', () => {
        show(wide);
        expect(text()).toContain('Podés aportar hasta 150 monedas.');
        wallet.set(null);
        fixture.detectChanges();
        expect(text()).toContain('Podés aportar hasta 150 monedas.');
      });
    });

    it('never accepts a contribution without the confirmation (CA1)', () => {
      show(openGoal);
      type('60');
      submit();

      expect(dialog()).not.toBeNull();
      expect(dialog()?.textContent).toContain('Vas a aportar 60 monedas');
      expect(contribute).not.toHaveBeenCalled();

      dialog()?.querySelectorAll<HTMLButtonElement>('generic-button button')[0].click();
      fixture.detectChanges();
      expect(dialog()).toBeNull();
      expect(contribute).not.toHaveBeenCalled();
    });

    const confirm = (): void => {
      dialog()?.querySelectorAll<HTMLButtonElement>('generic-button button')[1].click();
      fixture.detectChanges();
    };

    it('sends the confirmed amount with an idempotency key once the student confirms', () => {
      show(openGoal);
      type('60');
      submit();
      confirm();
      expect(contribute).toHaveBeenCalledOnce();
      const [courseId, goalId, request] = contribute.mock.calls[0] as unknown as [
        string,
        number,
        { amount: number; idempotencyKey: string },
      ];
      expect([courseId, goalId, request.amount]).toEqual(['COURSE_PROG4_2026', 10, 60]);
      expect(request.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
      expect(text()).toContain('Enviando tu aporte');
    });

    it('puts the status where the form was while the contribution is in flight', () => {
      show(openGoal);
      type('500');
      submit();
      confirm();
      expect(native().querySelector('app-goal-contribution-form')?.hasAttribute('hidden')).toBe(
        true,
      );
      expect(native().querySelector('app-goal-contribution-status')).not.toBeNull();

      contributions[0].next({
        contributionId: 1,
        requestedAmount: 130,
        effectiveAmount: 90,
        status: 'INCREASE_REQUESTED',
        myTotalAmount: 140,
        goalConfirmedAmount: 400,
        goalTargetAmount: 1000,
      });
      fixture.detectChanges();
      expect(text()).toContain('Estamos reservando tus 90 monedas');
      expect(reload).toHaveBeenCalled();

      show({
        myContribution: {
          ...baseGoal.myContribution,
          confirmedAmount: 140,
          pendingAmount: 0,
          status: 'HELD',
        },
      });
      expect(text()).toContain('Aportaste 90 monedas a la meta.');
    });

    it('moves the focus to the status, and back to the amount field once it is closed', async () => {
      show(openGoal);
      type('60');
      submit();
      confirm();
      await fixture.whenStable();
      expect(document.activeElement?.tagName.toLowerCase()).toBe('app-goal-contribution-status');

      contributions[0].error(new HttpErrorResponse({ status: 400, error: {} }));
      fixture.detectChanges();
      const close = Array.from(
        native().querySelectorAll<HTMLButtonElement>('app-goal-contribution-status button'),
      ).at(-1);
      close?.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(native().querySelector('app-goal-contribution-form')).not.toBeNull();
      expect(
        native().querySelector<HTMLInputElement>('app-goal-contribution-form input')?.value,
      ).toBe('60');
      expect(document.activeElement?.closest('app-goal-contribution-form')).not.toBeNull();
    });

    it('explains a backend rejection', () => {
      show(openGoal);
      type('60');
      submit();
      confirm();
      contributions[0].error(
        new HttpErrorResponse({
          status: 409,
          error: { type: 'https://tpi.example/problems/contribution-in-progress', status: 409 },
        }),
      );
      fixture.detectChanges();
      expect(text()).toContain('Ya tenés un aporte en proceso');
    });

    it('shows the loss warning in the confirmation of a forfeit goal (BDD 1)', () => {
      show({ ...openGoal, onFailure: 'FORFEIT' });
      type('60');
      submit();
      expect(dialog()?.textContent).toContain('perdés estas monedas');
    });

    describe('double click and keyboard (Taiga #9570)', () => {
      const formButton = (): HTMLButtonElement | null =>
        native().querySelector<HTMLButtonElement>(
          'app-goal-contribution-form generic-button button',
        );

      it('opens a single confirmation on a double click of Aportar', () => {
        show(openGoal);
        type('60');
        formButton()?.click();
        formButton()?.click();
        fixture.detectChanges();
        expect(native().querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
        expect(contribute).not.toHaveBeenCalled();
      });

      it('sends a single request on a double click of the confirm button', () => {
        show(openGoal);
        type('60');
        submit();
        const accept = dialog()?.querySelectorAll<HTMLButtonElement>('generic-button button')[1];
        accept?.click();
        accept?.click();
        fixture.detectChanges();
        expect(contribute).toHaveBeenCalledOnce();
      });

      it('sends nothing more while the first contribution is in flight', () => {
        show(openGoal);
        type('60');
        submit();
        confirm();
        expect(formButton()?.disabled).toBe(true);

        fixture.componentInstance.askConfirmation(60);
        fixture.detectChanges();
        expect(dialog()).toBeNull();
        expect(contribute).toHaveBeenCalledOnce();
      });

      it('sends nothing when the student presses Escape', () => {
        show(openGoal);
        type('60');
        submit();
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
        fixture.detectChanges();
        expect(dialog()).toBeNull();
        expect(contribute).not.toHaveBeenCalled();
      });

      it('leaves the loss warning out of the confirmation of a refund goal', () => {
        show(openGoal);
        type('60');
        submit();
        expect(dialog()?.textContent).toContain('Los aportes no se pueden retirar.');
        expect(dialog()?.textContent).not.toContain('perdés estas monedas');
      });
    });
  });

  it('exposes the goal progress as a named progressbar with its values (Taiga #9570)', () => {
    const bar = native().querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('40');
    expect(bar?.getAttribute('aria-valuemin')).toBe('0');
    expect(bar?.getAttribute('aria-valuemax')).toBe('100');
    expect(bar?.getAttribute('aria-valuetext')).toBe('400 de 1.000 monedas (40%)');
    expect(bar?.getAttribute('aria-label')).toBe('Progreso de la meta');
  });

  it('keeps one heading per section under the page title', () => {
    expect(native().querySelector('.page-title')?.tagName).toBe('H2');
    const sections = Array.from(native().querySelectorAll('section.block'));
    expect(sections).toHaveLength(4);
    for (const section of sections) {
      const heading = section.querySelector('h3');
      expect(section.getAttribute('aria-labelledby')).toBe(heading?.id);
    }
  });

  describe('goal texts (Task-11815)', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      // Before `baseGoal` closes (2026-11-20).
      vi.setSystemTime(new Date(Date.UTC(2026, 10, 15, 12, 0, 0)));
    });

    afterEach(() => vi.useRealTimers());

    it.each([
      [1, '1 carga'],
      [3, '3 cargas'],
    ])('words %i charge(s) in singular or plural', (charges, expected) => {
      show({ rewardItem: { ...baseGoal.rewardItem!, configuration: { charges } } });
      expect(native().querySelector('.reward-meta')?.textContent?.trim()).toBe(expected);
    });

    it.each([
      [1, '1 aportante'],
      [4, '4 aportantes'],
    ])('words %i contributor(s) in singular or plural', (count, expected) => {
      show({ contributorsCount: count });
      const metas = Array.from(native().querySelectorAll('.progress-meta .meta')).map(m =>
        m.textContent?.trim(),
      );
      expect(metas).toContain(expected);
    });

    it.each([
      ['CANCELLED', 'Se canceló antes del cierre'],
      ['FUNDED', 'Terminó antes del cierre'],
    ] as const)(
      'does not invent a closing date for a %s goal that ends early',
      (status, expected) => {
        show({ status, remainingSeconds: 0 });
        expect(text()).toContain(expected);
        expect(text()).not.toContain('Cerró el');
      },
    );

    it('says a funded goal closed on its date once that date has passed', () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 10, 25, 12, 0, 0)));
      show({ status: 'FUNDED', remainingSeconds: 0 });
      expect(text()).toContain('Cerró el');
      expect(text()).not.toContain('antes del cierre');
    });

    it('keeps a cancelled goal as cancelled once its scheduled date has passed', () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 10, 25, 12, 0, 0)));
      show({ status: 'CANCELLED', remainingSeconds: 0 });
      expect(text()).toContain('Se canceló');
      expect(text()).not.toContain('Cerró el');
      expect(text()).not.toContain('antes del cierre');
    });
  });
});
