import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { FieldInfoComponent } from './field-info.component';

@Component({
  imports: [FieldInfoComponent],
  template: `
    <app-field-info field="Redondeo de la nota" text="Cómo se redondea la nota final." />
  `,
})
class HostComponent {}

describe('FieldInfoComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  const button = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.field-info')!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('is a button named after its field, with the info icon', () => {
    expect(button().type).toBe('button');
    expect(button().getAttribute('aria-label')).toBe('Ayuda: Redondeo de la nota');
    expect(button().querySelector('generic-status-icon')).not.toBeNull();
  });

  it('explains the field in a tooltip that opens on keyboard focus', () => {
    button().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    // The kit renders the bubble in an overlay: reach it through the button it describes.
    const tooltip = document.getElementById(button().getAttribute('aria-describedby') ?? '');
    expect(tooltip?.textContent).toContain('Cómo se redondea la nota final.');
  });
});
