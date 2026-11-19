import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvaluatorSlot } from '../../data-access/evaluator-slots';
import { EvaluatorCandidatesComponent } from './evaluator-candidates.component';

const slot = (
  id: string,
  role: EvaluatorSlot['role'],
  place: number | null,
  extra: Partial<EvaluatorSlot> = {},
): EvaluatorSlot => ({
  id,
  label: `model-${id} · Groq`,
  role,
  slot: place,
  chatVerified: false,
  chosen: false,
  ...extra,
});

describe('EvaluatorCandidatesComponent', () => {
  let fixture: ComponentFixture<EvaluatorCandidatesComponent>;
  let component: EvaluatorCandidatesComponent;

  function render(slots: EvaluatorSlot[], extra: Record<string, unknown> = {}): HTMLElement {
    TestBed.configureTestingModule({
      imports: [EvaluatorCandidatesComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvaluatorCandidatesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('slots', slots);
    for (const [name, value] of Object.entries(extra)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';
  const discardButtons = (host: HTMLElement): HTMLElement[] =>
    Array.from(host.querySelectorAll<HTMLElement>('.row generic-button'));

  it('countsThePrincipalAmongTheThreePlaces_andShowsTheFreeOnes', () => {
    const host = render([slot('a', 'inUse', 1), slot('b', 'candidate', 2)]);

    expect(text(host)).toContain('Candidatos (2 de 3)');
    expect(host.querySelectorAll('.row.is-free').length).toBe(1);
    expect(text(host)).toContain('Lugar libre');
  });

  it('marksThePrincipal_andNeverOffersToDiscardIt', () => {
    const host = render([slot('a', 'inUse', 1), slot('b', 'candidate', 2)]);

    const rows = host.querySelectorAll('.row:not(.is-free)');
    expect(rows[0].classList).toContain('is-main');
    expect(rows[0].textContent).toContain('En uso');
    expect(rows[0].querySelector('generic-button')).toBeNull();
    expect(rows[1].querySelector('generic-button')).not.toBeNull();
  });

  it('saysEachCandidateStateInWords', () => {
    const host = render([
      slot('a', 'inUse', 1),
      slot('b', 'candidate', 2, { chosen: true, chatVerified: true }),
      slot('c', 'candidate', 3),
    ]);

    const rows = host.querySelectorAll('.row');
    expect(rows[1].textContent).toContain('Elegido para calibrar');
    expect(rows[1].textContent).toContain('Probado en chat');
    expect(rows[2].textContent).toContain('Pendiente de calibración');
    expect(rows[2].textContent).toContain('Sin probar en chat');
  });

  it('discardAsksFirst_andEmitsTheIdOnlyWhenConfirmed', () => {
    render([slot('a', 'inUse', 1), slot('b', 'candidate', 2)]);
    const discarded: string[] = [];
    component.discard.subscribe(id => discarded.push(id));

    discardButtons(fixture.nativeElement as HTMLElement)[0].click();
    fixture.detectChanges();
    expect(component.confirming()).toBe(true);
    expect(discarded).toEqual([]);

    fixture.debugElement.query(By.css('generic-confirm-modal')).triggerEventHandler('cancelled');
    expect(discarded).toEqual([]);
    expect(component.target()).toBeNull();

    discardButtons(fixture.nativeElement as HTMLElement)[0].click();
    fixture.detectChanges();
    fixture.debugElement.query(By.css('generic-confirm-modal')).triggerEventHandler('confirmed');
    expect(discarded).toEqual(['b']);
  });

  it('theTeacherSeesTheSameRowsWithoutActions', () => {
    const host = render(
      [slot('a', 'inUse', 1), slot('b', 'candidate', 2, { chatVerified: true })],
      { readOnly: true },
    );

    expect(discardButtons(host).length).toBe(0);
    expect(text(host)).toContain('Los cambia el administrador de la plataforma');
    expect(text(host)).not.toContain('Probado en chat');
    expect(text(host)).not.toContain('Se activa al aprobar el chat de prueba');
  });

  it('explainsHowToActivate_toTheAdministrator', () => {
    const host = render([slot('a', 'inUse', 1)]);

    expect(text(host)).toContain('Se activa al aprobar el chat de prueba o la calibración');
    expect(text(host)).toContain('«Guardar» no lo activa');
  });

  it('theModelAssignedToTheCourse_isShownApart_andDoesNotCountAsAPlace', () => {
    const host = render([slot('a', 'inUse', 1), slot('own', 'course', null)], { readOnly: true });

    expect(text(host)).toContain('Candidatos (1 de 3)');
    expect(text(host)).toContain('Asignado a tu curso');
  });

  it('offersTheSchemeInAFoldedSection', () => {
    const host = render([slot('a', 'inUse', 1)]);

    expect(host.querySelector('generic-disclosure')).not.toBeNull();
    expect(text(host)).toContain('¿Cómo funcionan los lugares?');
  });
});
