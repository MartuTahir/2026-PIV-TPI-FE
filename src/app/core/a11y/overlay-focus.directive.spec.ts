import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { GenericButton, GenericDrawer, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from './overlay-focus.directive';

@Component({
  selector: 'app-overlay-focus-host',
  imports: [GenericModal, GenericDrawer, GenericButton, OverlayFocusDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button id="modal-trigger" type="button" (click)="modalOpen.set(true)">Open modal</button>
    <button id="drawer-trigger" type="button" (click)="drawerOpen.set(true)">Open drawer</button>
    <generic-modal [(open)]="modalOpen" title="Delete item" closeLabel="Close">
      <input id="modal-input" />
      <div footer>
        <generic-button id="modal-cancel" (click)="modalOpen.set(false)">Cancel</generic-button>
        <button id="modal-last" type="button">Delete</button>
      </div>
    </generic-modal>
    <generic-drawer [(open)]="drawerOpen" title="Edit item" closeLabel="Close">
      <input id="drawer-input" />
    </generic-drawer>
  `,
})
class HostComponent {
  readonly modalOpen = signal(false);
  readonly drawerOpen = signal(false);
}

describe('OverlayFocusDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let root: HTMLElement;

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
  }

  function press(key: string, shiftKey = false): void {
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
  }

  beforeEach(async () => {
    // jsdom has no layout, so CDK would treat every element as hidden and find nothing to focus.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(10);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(10);
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    root.remove();
  });

  it('moves focus into the modal when it opens', async () => {
    const trigger = root.querySelector<HTMLButtonElement>('#modal-trigger')!;
    trigger.focus();
    trigger.click();
    await settle();

    const panel = root.querySelector('generic-modal [role="dialog"]')!;
    expect(panel).not.toBeNull();
    expect(panel.contains(document.activeElement)).toBe(true);
  });

  it('returns focus to the trigger when the modal closes with Escape', async () => {
    const trigger = root.querySelector<HTMLButtonElement>('#modal-trigger')!;
    trigger.focus();
    trigger.click();
    await settle();

    press('Escape');
    await settle();

    expect(root.querySelector('generic-modal [role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('returns focus to the trigger when closed from inside with the keyboard', async () => {
    const trigger = root.querySelector<HTMLButtonElement>('#modal-trigger')!;
    trigger.focus();
    trigger.click();
    await settle();

    fixture.componentInstance.modalOpen.set(false);
    await settle();

    expect(document.activeElement).toBe(trigger);
  });

  it('keeps Tab inside the modal', async () => {
    const trigger = root.querySelector<HTMLButtonElement>('#modal-trigger')!;
    trigger.focus();
    trigger.click();
    await settle();

    const last = root.querySelector<HTMLElement>('#modal-last')!;
    last.focus();
    const anchors = Array.from(document.querySelectorAll<HTMLElement>('.cdk-focus-trap-anchor'));
    expect(anchors.length).toBe(2);
    // Tabbing past the last control lands on the end anchor, which redirects inside.
    anchors[1].dispatchEvent(new FocusEvent('focus'));
    const panel = root.querySelector('generic-modal [role="dialog"]')!;
    expect(panel.contains(document.activeElement)).toBe(true);
  });

  it('manages focus for drawers as well', async () => {
    const trigger = root.querySelector<HTMLButtonElement>('#drawer-trigger')!;
    trigger.focus();
    trigger.click();
    await settle();

    const panel = root.querySelector('generic-drawer [role="dialog"]')!;
    expect(panel.contains(document.activeElement)).toBe(true);

    press('Escape');
    await settle();
    expect(document.activeElement).toBe(trigger);
  });

  it('does not steal focus while closed', async () => {
    const trigger = root.querySelector<HTMLButtonElement>('#modal-trigger')!;
    trigger.focus();
    await settle();
    expect(document.activeElement).toBe(trigger);
  });
});
