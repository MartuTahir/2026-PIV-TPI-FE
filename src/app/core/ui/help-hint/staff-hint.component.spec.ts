import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericStatusIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { StaffHintComponent } from './staff-hint.component';

describe('StaffHintComponent', () => {
  let fixture: ComponentFixture<StaffHintComponent>;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(StaffHintComponent);
    fixture.componentRef.setInput('text', 'Define quién decide la nota.');
    fixture.componentRef.setInput('label', 'Ayuda: Cómo se corrige');
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  function button(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button.trigger',
    )!;
  }

  function tooltip(): HTMLElement | null {
    return document.querySelector<HTMLElement>('[role="tooltip"]');
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
  });

  it('is a real button with the given name, so the keyboard and a screen reader reach it', () => {
    create();

    expect(button().type).toBe('button');
    expect(button().getAttribute('aria-label')).toBe('Ayuda: Cómo se corrige');
  });

  it('gives the text to the tooltip, drawn below the "i" by default', () => {
    create();
    const tip = fixture.debugElement.query(By.directive(GenericTooltip))
      .componentInstance as GenericTooltip;

    expect(tip.text()).toBe('Define quién decide la nota.');
    expect(tip.position()).toBe('bottom');
    expect(tip.disabled()).toBe(false);
  });

  it('draws the "i" at 12 px by default and bigger when asked', () => {
    create();
    const icon = (): GenericStatusIcon =>
      fixture.debugElement.query(By.directive(GenericStatusIcon))
        .componentInstance as GenericStatusIcon;
    expect(icon().size()).toBe(12);

    fixture.componentRef.setInput('iconSize', 20);
    fixture.detectChanges();

    expect(icon().size()).toBe(20);
  });

  it('keeps a 24 x 24 px target around the small icon', () => {
    create();
    const style = getComputedStyle(button());

    expect(['1.5rem', '24px']).toContain(style.minWidth);
    expect(['1.5rem', '24px']).toContain(style.minHeight);
  });

  it('opens the tooltip with the mouse over the "i" and closes it when the mouse leaves', async () => {
    create();
    const host = fixture.debugElement.query(By.directive(GenericTooltip))
      .nativeElement as HTMLElement;

    host.dispatchEvent(new MouseEvent('mouseenter'));
    await settle();
    expect(tooltip()?.textContent?.trim()).toBe('Define quién decide la nota.');

    host.dispatchEvent(new MouseEvent('mouseleave'));
    await settle();
    expect(tooltip()).toBeNull();
  });

  it('opens the tooltip with the keyboard focus and describes the button with it', async () => {
    create();

    button().focus();
    await settle();

    const shown = tooltip();
    expect(shown?.textContent?.trim()).toBe('Define quién decide la nota.');
    expect(button().getAttribute('aria-describedby')).toContain(shown!.id);
  });

  it('closes with Escape without moving the focus', async () => {
    create();
    button().focus();
    await settle();
    expect(tooltip()).not.toBeNull();

    button().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();

    expect(tooltip()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('shows no tooltip when there is no text', async () => {
    create({ text: '' });
    const tip = fixture.debugElement.query(By.directive(GenericTooltip))
      .componentInstance as GenericTooltip;
    expect(tip.disabled()).toBe(true);

    button().focus();
    await settle();

    expect(tooltip()).toBeNull();
  });
});
