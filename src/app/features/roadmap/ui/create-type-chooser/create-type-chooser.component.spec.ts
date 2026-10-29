import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';

import { GenericButton, GenericOptionCards } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CreateTypeChooserComponent } from './create-type-chooser.component';

describe('CreateTypeChooserComponent', () => {
  async function create(
    sections = [{ id: 'unit', name: 'Unit', xpThreshold: 0, order: 1, activities: [] }],
  ) {
    await TestBed.configureTestingModule({
      imports: [CreateTypeChooserComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(CreateTypeChooserComponent);
    fixture.componentRef.setInput('sections', sections);
    fixture.detectChanges();
    return fixture;
  }

  it('emits the selected kind and destination', async () => {
    const fixture = await create();
    const chosen = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    const cards = fixture.debugElement.query(By.directive(GenericOptionCards));
    (cards.componentInstance as GenericOptionCards).value.set('practical-challenge');
    fixture.detectChanges();
    const buttons = fixture.debugElement.queryAll(By.directive(GenericButton));
    buttons[1].triggerEventHandler('click', new MouseEvent('click'));
    expect(chosen).toHaveBeenCalledWith({ kind: 'practical-challenge', sectionId: 'unit' });
  });

  it('does not allow creating a node without a section', async () => {
    const fixture = await create([]);
    const chosen = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    const buttons = fixture.debugElement.queryAll(By.directive(GenericButton));
    expect((buttons[1].componentInstance as GenericButton).disabled()).toBe(true);
    expect(chosen).not.toHaveBeenCalled();
  });

  it('allows section creation without a destination and cancellation emits nothing', async () => {
    const fixture = await create([]);
    const chosen = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    const cards = fixture.debugElement.query(By.directive(GenericOptionCards));
    (cards.componentInstance as GenericOptionCards).value.set('section');
    fixture.detectChanges();
    const buttons = fixture.debugElement.queryAll(By.directive(GenericButton));
    buttons[0].triggerEventHandler('click', new MouseEvent('click'));
    expect(cancelled).toHaveBeenCalledOnce();
    expect(chosen).not.toHaveBeenCalled();
    buttons[1].triggerEventHandler('click', new MouseEvent('click'));
    expect(chosen).toHaveBeenCalledWith({ kind: 'section', sectionId: '' });
  });
});
