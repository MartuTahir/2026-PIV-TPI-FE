import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import {
  mockOverlayLayout,
  settle,
} from '../../../../../core/a11y/testing/overlay-focus-test-helpers';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { PresentationMode } from '../../data-access/content-catalog.models';

import { ModeChoiceDialogComponent } from './mode-choice-dialog.component';

describe('ModeChoiceDialogComponent', () => {
  let fixture: ComponentFixture<ModeChoiceDialogComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  // jsdom has no layout: without this CDK finds nothing visible to focus.
  beforeEach(() => mockOverlayLayout());

  afterEach(() => {
    vi.restoreAllMocks();
    host().remove();
  });

  const render = (open = true): ModeChoiceDialogComponent => {
    TestBed.configureTestingModule({ providers: [provideFakeI18n()] });
    fixture = TestBed.createComponent(ModeChoiceDialogComponent);
    fixture.componentRef.setInput('open', open);
    document.body.appendChild(host());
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

  it('moves the keyboard focus to the chosen card when it opens', async () => {
    render();
    await settle(fixture);

    expect(document.activeElement).toBe(radio('CLASSIC'));
  });

  it('follows the choice: with the arcade selected the focus starts there', async () => {
    TestBed.configureTestingModule({ providers: [provideFakeI18n()] });
    fixture = TestBed.createComponent(ModeChoiceDialogComponent);
    fixture.componentRef.setInput('value', 'ARCADE');
    fixture.componentRef.setInput('open', true);
    document.body.appendChild(host());
    await settle(fixture);

    expect(document.activeElement).toBe(radio('ARCADE'));
  });

  it('offers a way out to the roadmap only when the attempt knows where from', () => {
    const dialog = render();
    const leave = (): HTMLElement | undefined =>
      Array.from(host().querySelectorAll<HTMLElement>('generic-button')).find(button =>
        button.textContent?.includes('theoretical.attempt.header.backToRoadmap'),
      );
    let left = 0;
    dialog.left.subscribe(() => left++);

    expect(leave()).toBeUndefined();

    fixture.componentRef.setInput('canLeave', true);
    fixture.detectChanges();
    leave()?.click();

    expect(left).toBe(1);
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
