import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ItemIconPickerComponent } from './item-icon-picker.component';

describe('ItemIconPickerComponent', () => {
  let fixture: ComponentFixture<ItemIconPickerComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const slot = (): HTMLButtonElement | null =>
    host().querySelector<HTMLButtonElement>('.icon-slot');
  const choices = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('.icon-choice'));
  const openModal = (): void => {
    slot()?.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ItemIconPickerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ItemIconPickerComponent);
    fixture.componentRef.setInput('kind', 'heart');
    fixture.componentRef.setInput('selected', 'classic');
    fixture.detectChanges();
  });

  it('shows the current icon on a tile that names it and says it opens a dialog', () => {
    expect(slot()?.getAttribute('aria-label')).toBe('Cambiar ícono (actual: Clásico)');
    expect(slot()?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(slot()?.querySelector('app-item-variant-sprite')).not.toBeNull();
    expect(choices().length).toBe(0);
  });

  it('opens a modal with every variant of the kind', () => {
    openModal();

    expect(host().textContent).toContain('Elegí el ícono');
    expect(choices().length).toBe(12);
    expect(host().textContent).toContain('Esmeralda');
  });

  it('offers the thirteen chest designs for a chest', () => {
    fixture.componentRef.setInput('kind', 'chest');
    fixture.componentRef.setInput('selected', 'oak');
    fixture.detectChanges();
    openModal();

    expect(choices().length).toBe(13);
    expect(host().textContent).toContain('Dragón');
  });

  it('marks only the picked variant as pressed', () => {
    openModal();
    const pressed = choices().filter(button => button.getAttribute('aria-pressed') === 'true');

    expect(pressed.length).toBe(1);
    expect(pressed[0].textContent).toContain('Clásico');
  });

  it('emits the picked variant and closes the modal', () => {
    const picked: string[] = [];
    fixture.componentInstance.variantSelect.subscribe(id => picked.push(id));
    openModal();

    choices()
      .find(button => button.textContent?.includes('Zafiro'))
      ?.click();
    fixture.detectChanges();

    expect(picked).toEqual(['sapphire']);
    expect(choices().length).toBe(0);
  });

  it('uses the kit button styling for the tile and every option', () => {
    openModal();

    expect(slot()?.classList).toContain('tpi-btn');
    expect(choices().every(button => button.classList.contains('tpi-btn'))).toBe(true);
  });

  it('renders nothing for a kind without variants', () => {
    fixture.componentRef.setInput('kind', 'coin');
    fixture.detectChanges();

    expect(slot()).toBeNull();
  });
});
