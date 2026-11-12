import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericTooltip } from '@2026-p4-fe/ui';

import { TeacherPanelFigureHelpComponent } from './figure-help.component';

/** A screen that uses the help with a sentence, or with a help of several lines of its own. */
@Component({
  imports: [TeacherPanelFigureHelpComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-teacher-panel-figure-help
      label="Qué muestra la tarjeta Intentos"
      [text]="text()"
      [content]="rich() ? lines : null"
    />
    <ng-template #lines>
      <span class="line">Primera línea</span>
      <span class="line">Segunda línea</span>
    </ng-template>
  `,
})
class HostComponent {
  readonly text = signal('Intentos cerrados en la semana.');
  readonly rich = signal(false);
}

describe('TeacherPanelFigureHelpComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  const button = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')!;

  const tooltip = (): GenericTooltip =>
    fixture.debugElement.query(By.directive(GenericTooltip)).componentInstance as GenericTooltip;

  /** Moves the keyboard focus into the button, which is what opens its tooltip. */
  function focus(): void {
    button().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
  }

  const bubble = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="tooltip"]');

  it('figureHelp_button_isAKeyboardControlNamedAfterWhatItExplains', () => {
    // GIVEN / WHEN: the help as the screen draws it

    // THEN: a real button, so Tab reaches it and it never submits a form
    expect(button().getAttribute('aria-label')).toBe('Qué muestra la tarjeta Intentos');
    expect(button().type).toBe('button');
    expect(button().disabled).toBe(false);
    expect(button().getAttribute('tabindex')).toBeNull();
  });

  it('figureHelp_icon_isTheOneOfTheTableHeadersAndIsHiddenFromScreenReaders', () => {
    // GIVEN / WHEN
    const icon = button().querySelector('svg');

    // THEN: the name of the button is its label alone
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.getAttribute('focusable')).toBe('false');
    expect(icon?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(icon?.querySelector('circle')?.getAttribute('r')).toBe('9');
    expect((button().textContent ?? '').trim()).toBe('');
  });

  it('figureHelp_tooltip_saysTheSentenceAboveTheButton', () => {
    // GIVEN / WHEN: nothing is open yet
    expect(bubble()).toBeNull();

    // THEN
    expect(tooltip().text()).toBe('Intentos cerrados en la semana.');
    expect(tooltip().position()).toBe('top');
  });

  it('figureHelp_focused_opensTheTooltipAndDescribesTheButtonWithIt', () => {
    // GIVEN / WHEN
    focus();

    // THEN
    expect(bubble()?.textContent?.trim()).toBe('Intentos cerrados en la semana.');
    expect(button().getAttribute('aria-describedby')).toBe(bubble()?.id ?? null);
  });

  it('figureHelp_escape_closesTheTooltipAndKeepsTheFocusOnTheButton', () => {
    // GIVEN
    button().focus();
    focus();
    expect(bubble()).not.toBeNull();

    // WHEN
    button().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    // THEN
    expect(bubble()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('figureHelp_richContent_drawsTheLinesOfTheScreenInsteadOfTheSentence', () => {
    // GIVEN
    fixture.componentInstance.rich.set(true);
    fixture.detectChanges();

    // WHEN
    focus();

    // THEN
    const lines = Array.from(bubble()?.querySelectorAll('.line') ?? []).map(line =>
      line.textContent?.trim(),
    );
    expect(lines).toEqual(['Primera línea', 'Segunda línea']);
    expect(bubble()?.textContent).not.toContain('Intentos cerrados');
  });

  it('figureHelp_noTextNorContent_opensNoEmptyTooltip', () => {
    // GIVEN
    fixture.componentInstance.text.set('');
    fixture.detectChanges();

    // WHEN
    focus();

    // THEN
    expect(bubble()).toBeNull();
  });
});
