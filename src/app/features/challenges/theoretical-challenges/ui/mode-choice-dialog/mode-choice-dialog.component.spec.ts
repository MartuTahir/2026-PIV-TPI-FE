import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { PresentationMode } from '../../data-access/content-catalog.models';

import { ModeChoiceDialogComponent } from './mode-choice-dialog.component';

describe('ModeChoiceDialogComponent', () => {
  let fixture: ComponentFixture<ModeChoiceDialogComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const render = (open = true): ModeChoiceDialogComponent => {
    TestBed.configureTestingModule({ providers: [provideFakeI18n()] });
    fixture = TestBed.createComponent(ModeChoiceDialogComponent);
    fixture.componentRef.setInput('open', open);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  const radio = (value: string): HTMLInputElement =>
    host().querySelector<HTMLInputElement>(`input[value="${value}"]`)!;

  it('asks how to see the challenge in a modal with the two views (HU97 CA1)', () => {
    render();

    const dialog = host().querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(host().textContent).toContain('theoretical.attempt.modeChoice.title');
    expect(host().querySelectorAll('input[type="radio"]').length).toBe(2);
  });

  it('shows nothing while it is closed', () => {
    render(false);

    expect(host().querySelector('[role="dialog"]')).toBeNull();
    expect(host().querySelector('input[type="radio"]')).toBeNull();
  });

  it('cannot be dismissed: no close button, and Escape and the backdrop do nothing', () => {
    render();

    expect(host().querySelector('.tpi-modal-head button')).toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    host().querySelector<HTMLElement>('.backdrop')?.click();
    fixture.detectChanges();

    expect(host().querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('starts on the view it is given and confirms the one selected', () => {
    const dialog = render();
    fixture.componentRef.setInput('value', 'ARCADE');
    fixture.detectChanges();
    const chosen: PresentationMode[] = [];
    dialog.chosen.subscribe(mode => chosen.push(mode));

    expect(radio('ARCADE').checked).toBe(true);

    radio('CLASSIC').click();
    fixture.detectChanges();
    const start = Array.from(host().querySelectorAll<HTMLElement>('generic-button')).find(button =>
      button.textContent?.includes('theoretical.attempt.modeChoice.start'),
    );
    start?.click();

    expect(dialog.value()).toBe('CLASSIC');
    expect(chosen).toEqual(['CLASSIC']);
  });
});
