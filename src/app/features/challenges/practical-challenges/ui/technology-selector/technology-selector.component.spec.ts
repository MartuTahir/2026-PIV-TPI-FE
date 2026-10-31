import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TechnologyOption } from '../../data-access/technology-selection.models';
import { TechnologySelectorComponent, TechnologyToggle } from './technology-selector.component';

function option(
  id: string,
  kind: TechnologyOption['kind'],
  language: string | null = null,
): TechnologyOption {
  return { id, name: id, language, kind, available: true, reason: null, combinations: [] };
}
const OPTIONS = [
  option('java', 'backend', 'JAVA'),
  option('angular', 'frontend'),
  option('sql-query', 'neutral'),
  option('h2', 'persistence'),
];

describe('TechnologySelectorComponent', () => {
  let fixture: ComponentFixture<TechnologySelectorComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const cards = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll('button.technology-card'));
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TechnologySelectorComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(TechnologySelectorComponent);
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.detectChanges();
  });

  it('groups catalog entries and labels each whole card as a pressed button', () => {
    expect(host().querySelectorAll('section.group').length).toBe(2);
    expect(cards().map(card => card.querySelector('.card-name')?.textContent?.trim())).toEqual([
      'java',
      'angular',
      'Consultas SQL',
      'Base H2 en la app',
    ]);
    expect(cards().every(card => card.getAttribute('aria-pressed') === 'false')).toBe(true);
    expect(cards().map(card => card.getAttribute('data-kind'))).toEqual([
      'backend',
      'frontend',
      'neutral',
      'persistence',
    ]);
    expect(
      cards().every(
        card => card.getAttribute('aria-describedby') === host().querySelector('.feedback')?.id,
      ),
    ).toBe(true);
  });

  it('emits selection and deselection through pointer and keyboard activation', () => {
    const toggles: TechnologyToggle[] = [];
    fixture.componentInstance.toggled.subscribe(toggle => toggles.push(toggle));
    cards()[0].click();
    fixture.componentRef.setInput('selection', ['java']);
    fixture.detectChanges();
    expect(cards()[0].getAttribute('aria-pressed')).toBe('true');
    cards()[0].focus();
    cards()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    cards()[0].click();
    expect(toggles).toEqual([
      { id: 'java', checked: true },
      { id: 'java', checked: false },
    ]);
  });

  it('keeps unavailable cards focusable, announces the reason, and does not select them', () => {
    const toggles: TechnologyToggle[] = [];
    fixture.componentInstance.toggled.subscribe(toggle => toggles.push(toggle));
    fixture.componentRef.setInput('reasons', { angular: 'Angular no está configurado' });
    fixture.detectChanges();
    cards()[1].focus();
    fixture.detectChanges();
    expect(cards()[1].getAttribute('aria-disabled')).toBe('true');
    expect(cards()[1].querySelector('.card-role')?.textContent?.trim()).toBe('No disponible');
    expect(host().querySelector('.feedback')?.textContent).toContain('Angular no está configurado');
    cards()[1].click();
    expect(toggles).toEqual([]);
  });

  it('explains H2 without Java and shows the SQL description in the fixed feedback line', () => {
    cards()[3].focus();
    fixture.detectChanges();
    expect(host().querySelector('.feedback')?.textContent).toContain('marcá Java primero');
    cards()[2].focus();
    fixture.detectChanges();
    expect(host().querySelector('.feedback')?.textContent).toContain('El alumno escribe consultas');
    fixture.componentRef.setInput('selection', ['java']);
    cards()[3].focus();
    fixture.detectChanges();
    expect(host().querySelector('.feedback')?.textContent).toContain('schema.sql y data.sql');
  });

  it('lets an already selected technology be removed if the catalog later marks it unavailable', () => {
    fixture.componentRef.setInput('selection', ['angular']);
    fixture.componentRef.setInput('reasons', { angular: 'No disponible ahora' });
    fixture.detectChanges();
    expect(cards()[1].getAttribute('aria-disabled')).toBe('false');
  });
});
