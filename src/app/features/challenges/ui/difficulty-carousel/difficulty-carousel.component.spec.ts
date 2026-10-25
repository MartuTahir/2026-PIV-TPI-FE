import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { DifficultyCarouselComponent } from './difficulty-carousel.component';

describe('DifficultyCarouselComponent', () => {
  let fixture: ComponentFixture<DifficultyCarouselComponent>;
  let component: DifficultyCarouselComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DifficultyCarouselComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(DifficultyCarouselComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the three mockup levels with a listbox selection and active underline wrapper', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.seg.dcar')?.getAttribute('role')).toBe('listbox');
    expect(root.querySelectorAll('.dc-item').length).toBe(3);
    expect(root.querySelectorAll('button[genericButton]').length).toBe(5);
    expect(root.querySelector('.dc-item.on')?.getAttribute('data-v')).toBe('MEDIUM');
    expect(root.querySelector('.dc-arrow.prev')).toBeTruthy();
    expect(root.querySelector('.dc-arrow.next')).toBeTruthy();
  });

  it('loops through levels and selects by keyboard', () => {
    const root = (fixture.nativeElement as HTMLElement).querySelector('.dcar')!;
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(component.value()).toBe('ADVANCED');
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(component.value()).toBe('BASIC');
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(component.value()).toBe('BASIC');
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(component.value()).toBe('ADVANCED');
  });

  it('keeps aria-selected in sync when an option is selected', () => {
    const option = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-v="BASIC"]',
    )!;
    option.click();
    fixture.detectChanges();
    expect(component.value()).toBe('BASIC');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('[data-v="BASIC"]')
        ?.getAttribute('aria-selected'),
    ).toBe('true');
  });
});
