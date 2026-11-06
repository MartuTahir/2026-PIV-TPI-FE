import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericButton, GenericTooltip } from '@2026-p4-fe/ui';

import { AttendanceHelpComponent } from './attendance-help.component';

describe('AttendanceHelpComponent', () => {
  let fixture: ComponentFixture<AttendanceHelpComponent>;

  function render(text: string, label: string): void {
    fixture.componentRef.setInput('text', text);
    fixture.componentRef.setInput('label', label);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceHelpComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AttendanceHelpComponent);
  });

  it('is a one-line tooltip on the kit icon button, named by the label', () => {
    render('Explicación de la tabla', 'Ayuda sobre la tabla');

    const tooltip = fixture.debugElement.query(By.directive(GenericTooltip))
      .componentInstance as GenericTooltip;
    expect(tooltip.text()).toBe('Explicación de la tabla');

    const button = fixture.debugElement.query(By.directive(GenericButton))
      .componentInstance as GenericButton;
    expect(button.iconOnly()).toBe(true);
    expect(button.ariaLabel()).toBe('Ayuda sobre la tabla');
  });

  it('draws no hand-made "?" button', () => {
    render('Explicación de la tabla', 'Ayuda sobre la tabla');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button.help')).toBeNull();
    expect(host.textContent).not.toContain('?');
  });
});
