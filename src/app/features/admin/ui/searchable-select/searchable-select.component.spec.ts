import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SearchableSelectComponent } from './searchable-select.component';

describe('SearchableSelectComponent', () => {
  let fixture: ComponentFixture<SearchableSelectComponent>;
  let picked: string[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchableSelectComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SearchableSelectComponent);
    fixture.componentRef.setInput('label', 'Curso');
    fixture.componentRef.setInput('options', [
      { value: 'c1', label: 'Programación II' },
      { value: 'c2', label: 'Bases de Datos' },
      { value: 'c3', label: 'Programación III' },
    ]);
    picked = [];
    fixture.componentInstance.valueChange.subscribe(value => picked.push(value));
    fixture.detectChanges();
  });

  function input(): HTMLInputElement {
    return (fixture.nativeElement as HTMLElement).querySelector('input')!;
  }

  function options(): string[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[role="option"]'),
    ).map(option => option.textContent?.trim() ?? '');
  }

  function type(text: string): void {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function press(key: string): void {
    input().dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
  }

  it('click_opensTheWholeList', () => {
    input().click();
    fixture.detectChanges();

    expect(options()).toEqual(['Programación II', 'Bases de Datos', 'Programación III']);
  });

  it('typing_filtersIgnoringCaseAndAccents', () => {
    type('PROGRAMACION');

    expect(options()).toEqual(['Programación II', 'Programación III']);
  });

  it('typing_noMatch_saysSo', () => {
    type('zzz');

    expect(options()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin coincidencias');
  });

  it('arrowsAndEnter_pickTheActiveOption', () => {
    type('prog');
    press('ArrowDown');
    press('Enter');

    expect(picked).toEqual(['c3']);
    expect(options()).toEqual([]);
  });

  it('escape_closesWithoutPicking', () => {
    type('bases');
    press('Escape');

    expect(picked).toEqual([]);
    expect(fixture.componentInstance.isOpen()).toBe(false);
  });

  it('closed_showsThePickedOptionLabel', () => {
    fixture.componentRef.setInput('value', 'c2');
    fixture.detectChanges();

    expect(fixture.componentInstance.text()).toBe('Bases de Datos');
  });
});
