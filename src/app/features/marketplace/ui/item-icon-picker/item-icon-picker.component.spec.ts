import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { pickableIconVariants } from '../../data-access/item-icon';
import { ItemIconPickerComponent } from './item-icon-picker.component';

describe('ItemIconPickerComponent', () => {
  let fixture: ComponentFixture<ItemIconPickerComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  /** The popover's trigger button, which wraps the icon slot. */
  const slot = (): HTMLButtonElement | null =>
    host().querySelector<HTMLButtonElement>('generic-popover button');
  /** The floating panel, rendered by the overlay at the end of the document. */
  const panel = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('.cdk-overlay-container [role="dialog"]');
  const groups = (): HTMLElement[] =>
    Array.from(panel()?.querySelectorAll<HTMLElement>('[role="group"]') ?? []);
  const options = (row: 0 | 1): HTMLButtonElement[] =>
    Array.from(groups()[row]?.querySelectorAll<HTMLButtonElement>('.icon-choice') ?? []);
  const art = (element: Element | null | undefined): string =>
    element?.querySelector('generic-item-icon svg')?.innerHTML ?? '';

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function openPanel(): Promise<void> {
    slot()?.focus();
    slot()?.click();
    await settle();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ItemIconPickerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ItemIconPickerComponent);
    fixture.componentRef.setInput('kind', 'heart');
    fixture.componentRef.setInput('maxShape', 3);
    fixture.componentRef.setInput('variants', pickableIconVariants('LIFE'));
    fixture.componentRef.setInput('shape', 2);
    fixture.componentRef.setInput('variant', 'default');
    fixture.detectChanges();
  });

  afterEach(() => {
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  it('shows the current icon on a closed popover trigger that names its shape and colour', () => {
    expect(slot()?.getAttribute('aria-label')).toBe('Cambiar ícono (actual: forma 2, Clásico)');
    expect(slot()?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(slot()?.getAttribute('aria-expanded')).toBe('false');
    expect(art(slot())).not.toBe('');
    expect(panel()).toBeNull();
  });

  it('opens a Forma row with every shape and a Color row with the given colours', async () => {
    await openPanel();

    expect(panel()?.getAttribute('aria-label')).toBe('Elegí el ícono');
    expect(panel()?.textContent).toContain('Se guarda con la oferta');
    expect(groups().map(group => group.getAttribute('aria-labelledby'))).toEqual([
      'icon-shape-title',
      'icon-color-title',
    ]);
    expect(panel()?.querySelector('#icon-shape-title')?.textContent?.trim()).toBe('Forma');
    expect(panel()?.querySelector('#icon-color-title')?.textContent?.trim()).toBe('Color');
    expect(options(0).map(button => button.textContent?.trim())).toEqual([
      'Forma 1',
      'Forma 2',
      'Forma 3',
    ]);
    expect(options(1).map(button => button.textContent?.trim())).toEqual([
      'Clásico',
      'Azul',
      'Amatista',
      'Ámbar',
      'Esmeralda',
    ]);
    expect(panel()?.contains(document.activeElement)).toBe(true);
  });

  it('draws every shape with the picked colour and every colour at the picked shape', async () => {
    fixture.componentRef.setInput('variant', 'emerald');
    await openPanel();

    // The heart's red becomes the emerald ramp in every shape option.
    expect(options(0).every(button => art(button).includes('#1f9a55'))).toBe(true);
    // The emerald colour option draws the same shape and colour as the slot.
    expect(art(options(1)[4])).toBe(art(slot()));
    expect(art(options(0)[1])).toBe(art(slot()));
    expect(art(options(0)[0])).not.toBe(art(slot()));
  });

  it('marks one pressed option per row', async () => {
    fixture.componentRef.setInput('variant', 'azure');
    await openPanel();
    const pressed = (row: 0 | 1): string[] =>
      options(row)
        .filter(button => button.getAttribute('aria-pressed') === 'true')
        .map(button => button.textContent?.trim() ?? '');

    expect(pressed(0)).toEqual(['Forma 2']);
    expect(pressed(1)).toEqual(['Azul']);
  });

  it('emits the picked shape and colour and keeps the popover open', async () => {
    const shapes: number[] = [];
    const variants: string[] = [];
    fixture.componentInstance.shapeSelect.subscribe(shape => shapes.push(shape));
    fixture.componentInstance.variantSelect.subscribe(variant => variants.push(variant));
    await openPanel();

    options(0)[2]?.click();
    await settle();
    options(1)[3]?.click();
    await settle();

    expect(shapes).toEqual([3]);
    expect(variants).toEqual(['amber']);
    expect(panel()).not.toBeNull();
    expect(slot()?.getAttribute('aria-expanded')).toBe('true');
  });

  it('closes with Escape and returns the focus to the slot', async () => {
    await openPanel();
    options(1)[2]?.focus();

    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await settle();

    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(slot());
  });

  it('lines both rows up in five columns', async () => {
    await openPanel();

    const grids = Array.from(panel()?.querySelectorAll<HTMLElement>('.icon-grid') ?? []);
    expect(grids.length).toBe(2);
    expect(grids.map(grid => getComputedStyle(grid).gridTemplateColumns)).toEqual([
      'repeat(5, minmax(0, 1fr))',
      'repeat(5, minmax(0, 1fr))',
    ]);
  });

  it('offers four shapes for a shield', async () => {
    fixture.componentRef.setInput('kind', 'shield');
    fixture.componentRef.setInput('maxShape', 4);
    fixture.componentRef.setInput('variants', pickableIconVariants('SHIELD'));
    fixture.detectChanges();
    await openPanel();

    expect(options(0).length).toBe(4);
    expect(options(1).map(button => button.textContent?.trim())).not.toContain('Azul');
    expect(options(1).map(button => button.textContent?.trim())).toContain('Carmesí');
  });

  it('uses the kit button styling for every option and the kit trigger for the slot', async () => {
    await openPanel();

    expect(slot()?.classList).toContain('tpi-popover-trigger');
    expect(
      [...options(0), ...options(1)].every(button => button.classList.contains('tpi-btn')),
    ).toBe(true);
  });
});
