import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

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
  const choices = (): HTMLButtonElement[] =>
    Array.from(panel()?.querySelectorAll<HTMLButtonElement>('.icon-choice') ?? []);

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
    fixture.componentRef.setInput('selected', 'classic');
    fixture.detectChanges();
  });

  afterEach(() => {
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  it('shows the current icon on a closed popover trigger that names it', () => {
    expect(slot()?.getAttribute('aria-label')).toBe('Cambiar ícono (actual: Clásico)');
    expect(slot()?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(slot()?.getAttribute('aria-expanded')).toBe('false');
    expect(slot()?.querySelector('.icon-slot app-item-variant-sprite')).not.toBeNull();
    expect(panel()).toBeNull();
  });

  it('opens a popover with every variant of the kind and moves the focus into it', async () => {
    await openPanel();

    expect(slot()?.getAttribute('aria-expanded')).toBe('true');
    expect(choices().length).toBe(12);
    expect(panel()?.textContent).toContain('Esmeralda');
    expect(panel()?.contains(document.activeElement)).toBe(true);
  });

  it('lays the variants out in exactly four columns', async () => {
    await openPanel();

    const grid = panel()?.querySelector<HTMLElement>('.icon-grid');
    expect(grid).not.toBeNull();
    expect(getComputedStyle(grid!).gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
  });

  it('names the panel and keeps the local preview note', async () => {
    await openPanel();

    expect(panel()?.getAttribute('aria-label')).toBe('Elegí el ícono');
    expect(panel()?.textContent).toContain('Elegí el ícono');
    expect(panel()?.textContent).toContain('todavía no se guarda ni se muestra en la tienda');
    expect(panel()?.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Ícono');
  });

  it('offers the thirteen chest designs for a chest', async () => {
    fixture.componentRef.setInput('kind', 'chest');
    fixture.componentRef.setInput('selected', 'oak');
    fixture.detectChanges();
    await openPanel();

    expect(choices().length).toBe(13);
    expect(panel()?.textContent).toContain('Dragón');
  });

  it('marks only the picked variant as pressed', async () => {
    await openPanel();
    const pressed = choices().filter(button => button.getAttribute('aria-pressed') === 'true');

    expect(pressed.length).toBe(1);
    expect(pressed[0].textContent).toContain('Clásico');
  });

  it('emits the picked variant, closes the popover and returns the focus to the slot', async () => {
    const picked: string[] = [];
    fixture.componentInstance.variantSelect.subscribe(id => picked.push(id));
    await openPanel();
    const sapphire = choices().find(button => button.textContent?.includes('Zafiro'));

    sapphire?.focus();
    sapphire?.click();
    await settle();

    expect(picked).toEqual(['sapphire']);
    expect(panel()).toBeNull();
    expect(slot()?.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(slot());
  });

  it('closes with Escape without picking and returns the focus to the slot', async () => {
    const picked: string[] = [];
    fixture.componentInstance.variantSelect.subscribe(id => picked.push(id));
    await openPanel();
    choices()[3]?.focus();

    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await settle();

    expect(panel()).toBeNull();
    expect(picked).toEqual([]);
    expect(document.activeElement).toBe(slot());
  });

  it('uses the kit button styling for every option and the kit trigger for the slot', async () => {
    await openPanel();

    expect(slot()?.classList).toContain('tpi-popover-trigger');
    expect(choices().every(button => button.classList.contains('tpi-btn'))).toBe(true);
  });

  it('renders nothing for a kind without variants', () => {
    fixture.componentRef.setInput('kind', 'coin');
    fixture.detectChanges();

    expect(host().querySelector('generic-popover')).toBeNull();
    expect(host().querySelector('button')).toBeNull();
  });
});
