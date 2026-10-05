import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LanguageSwitcherComponent } from './language-switcher.component';

describe('LanguageSwitcherComponent', () => {
  let fixture: ComponentFixture<LanguageSwitcherComponent>;
  let component: LanguageSwitcherComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LanguageSwitcherComponent] });
    fixture = TestBed.createComponent(LanguageSwitcherComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function getSelect(): HTMLSelectElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select')!;
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders ES and EN options with ES selected by default', () => {
    const select = getSelect();
    const labels = Array.from(select.options).map(option => option.textContent?.trim());

    expect(labels).toEqual(['ES', 'EN']);
    expect(component.selected()).toBe('es');
  });

  it('updates the selection when the user picks another language', () => {
    const select = getSelect();
    select.value = 'en';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.selected()).toBe('en');
  });
});
