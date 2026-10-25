import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  IntegritySnapshotPlayerComponent,
  readableAnswer,
} from './integrity-snapshot-player.component';

describe('IntegritySnapshotPlayerComponent', () => {
  let fixture: ComponentFixture<IntegritySnapshotPlayerComponent>;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IntegritySnapshotPlayerComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(IntegritySnapshotPlayerComponent);
    fixture.componentRef.setInput('snapshots', [
      { seq: 1, clientTs: '', text: 'respuesta externa' },
      { seq: 2, clientTs: '', text: 'respuesta externa final' },
    ]);
    fixture.componentRef.setInput('events', [
      // The paste always comes before the snapshot that already contains it.
      { seq: 0, type: 'PASTE', clientTs: '', data: { length: 7, internal: false } },
    ]);
    fixture.detectChanges();
  });
  it('highlights the pasted suffix and advances with the arrow key', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('mark')?.textContent).toBe('externa');
    const slider = root.querySelector<HTMLElement>('[role="slider"]')!;
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(fixture.componentInstance.index()).toBe(1);
  });
  it('toggles playback with the space key', () => {
    const root = fixture.nativeElement as HTMLElement;
    const slider = root.querySelector<HTMLElement>('[role="slider"]')!;
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(fixture.componentInstance.playing()).toBe(true);
    fixture.componentInstance.playing.set(false);
  });
  it('shows the stored answer as text instead of its JSON', () => {
    expect(readableAnswer('{"answer":"Paris"}')).toBe('Paris');
    expect(readableAnswer('{"value":3}')).toBe('3');
    expect(readableAnswer('{"answer":"Pa')).toBe('{"answer":"Pa');
    expect(readableAnswer('texto libre')).toBe('texto libre');
  });
});
