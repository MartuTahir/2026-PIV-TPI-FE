import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { AttendanceHelpComponent } from './attendance-help.component';

describe('AttendanceHelpComponent', () => {
  let fixture: ComponentFixture<AttendanceHelpComponent>;

  function render(text: string, label: string): HelpHintComponent {
    fixture.componentRef.setInput('text', text);
    fixture.componentRef.setInput('label', label);
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(HelpHintComponent))
      .componentInstance as HelpHintComponent;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceHelpComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(AttendanceHelpComponent);
  });

  it('is the shared help hint, not a hand-made "?" button', () => {
    const hint = render('Explicación de la tabla', 'Ayuda sobre la tabla');

    expect(hint.buttonLabel()).toBe('Ayuda sobre la tabla');
    expect(hint.title()).toBe('Ayuda sobre la tabla');
    expect(hint.steps()).toEqual(['Explicación de la tabla']);
    // The old local button: a `.help` button with a "?" character drawn by hand.
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button.help')).toBeNull();
    expect(host.textContent).not.toContain('?');
  });
});
