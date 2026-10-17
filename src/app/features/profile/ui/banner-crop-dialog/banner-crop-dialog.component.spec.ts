import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { BannerCropDialogComponent } from './banner-crop-dialog.component';

interface CropDialogInternals {
  startDrag(event: PointerEvent): void;
  endDrag(event: PointerEvent): void;
  onKey(event: KeyboardEvent): void;
  natural: { set(value: { width: number; height: number }): void };
  frameWidth: { set(value: number): void };
  focusX(): number;
}

describe('BannerCropDialogComponent interactions', () => {
  let fixture: ComponentFixture<BannerCropDialogComponent>;
  let component: CropDialogInternals;

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {
          // The test controls the frame width directly.
        }
        disconnect(): void {
          // No native observer was registered by this stub.
        }
      },
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:banner');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [BannerCropDialogComponent],
      providers: [provideFakeI18n({})],
    });
    fixture = TestBed.createComponent(BannerCropDialogComponent);
    fixture.componentRef.setInput(
      'source',
      new File(['banner'], 'banner.png', { type: 'image/png' }),
    );
    fixture.detectChanges();
    component = fixture.componentInstance as unknown as CropDialogInternals;
    component.natural.set({ width: 1200, height: 600 });
    component.frameWidth.set(600);
  });

  it('moves the image left when ArrowLeft is pressed', () => {
    const event = { key: 'ArrowLeft', preventDefault: vi.fn() } as unknown as KeyboardEvent;

    component.onKey(event);

    expect(component.focusX()).toBeGreaterThan(0.5);
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it('ignores non-primary pointer buttons', () => {
    const setPointerCapture = vi.fn();
    component.startDrag({
      button: 2,
      pointerId: 1,
      currentTarget: { setPointerCapture },
    } as unknown as PointerEvent);

    expect(setPointerCapture).not.toHaveBeenCalled();
  });

  it('does not release a pointer capture that was already cancelled', () => {
    const target = {
      setPointerCapture: vi.fn(),
      hasPointerCapture: vi.fn(() => false),
      releasePointerCapture: vi.fn(),
    };
    component.startDrag({
      button: 0,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      currentTarget: target,
    } as unknown as PointerEvent);

    component.endDrag({ pointerId: 1, currentTarget: target } as unknown as PointerEvent);

    expect(target.hasPointerCapture).toHaveBeenCalledWith(1);
    expect(target.releasePointerCapture).not.toHaveBeenCalled();
  });
});
