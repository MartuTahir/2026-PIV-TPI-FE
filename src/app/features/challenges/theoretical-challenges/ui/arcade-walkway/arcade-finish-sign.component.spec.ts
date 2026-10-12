import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ArcadeFinishSignComponent } from './arcade-finish-sign.component';

describe('ArcadeFinishSignComponent', () => {
  let fixture: ComponentFixture<ArcadeFinishSignComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(ArcadeFinishSignComponent);
    fixture.componentRef.setInput('score', 2);
    fixture.componentRef.setInput('total', 3);
  });

  it('renders the completed score, optional grade, and emits the detail action once', () => {
    const detail = vi.fn();
    fixture.componentInstance.detail.subscribe(detail);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.finish-score')?.textContent).toContain('2 de 3 correctas');
    expect(host.querySelector('.finish-grade')).toBeNull();

    fixture.componentRef.setInput('grade', '80,00');
    fixture.detectChanges();
    expect(host.querySelector('.finish-grade')?.textContent).toContain('80,00');

    host.querySelector<HTMLButtonElement>('.finish-detail')!.click();
    expect(detail).toHaveBeenCalledTimes(1);
  });
});
