import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { PracticalLaunchHandoff } from '../../data-access/practical-launch-handoff';
import { LateAttemptNoticeComponent } from './late-attempt-notice.component';

describe('LateAttemptNoticeComponent', () => {
  let fixture: ComponentFixture<LateAttemptNoticeComponent>;
  let handoff: PracticalLaunchHandoff;
  let navigate: ReturnType<typeof vi.fn>;

  const query = (selector: string): HTMLElement | null =>
    elementOf(fixture).querySelector(selector);

  beforeEach(() => {
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [LateAttemptNoticeComponent],
      providers: [provideSpanishI18n(), { provide: Router, useValue: { navigate } }],
    });
    handoff = TestBed.inject(PracticalLaunchHandoff);
    fixture = TestBed.createComponent(LateAttemptNoticeComponent);
    fixture.detectChanges();
  });

  it('renders nothing while no attempt arrived late', () => {
    expect(query('[data-testid="late-attempt-notice"]')).toBeNull();
  });

  it('announces a late attempt in a live region without taking the focus', () => {
    handoff.announceLate({ attemptId: 'att-1', queryParams: { desafioId: 'chal-1' } });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Tu intento se abrió');
    expect(query('[data-testid="late-attempt-notice"] [role="status"]')).not.toBeNull();
    expect(elementOf(fixture).contains(document.activeElement)).toBe(false);
  });

  it('opens the attempt page on demand and asks for the code once', () => {
    handoff.announceLate({
      attemptId: 'att-1',
      queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1' },
    });
    fixture.detectChanges();

    query('[data-testid="late-attempt-open"] button')?.click();
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-1'], {
      queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1' },
    });
    expect(handoff.consumeCodeRequest('att-1')).toBe(true);
    expect(query('[data-testid="late-attempt-notice"]')).toBeNull();
  });

  it('can be dismissed without opening anything', () => {
    handoff.announceLate({ attemptId: 'att-1', queryParams: {} });
    fixture.detectChanges();

    query('[data-testid="late-attempt-dismiss"] button')?.click();
    fixture.detectChanges();

    expect(navigate).not.toHaveBeenCalled();
    expect(query('[data-testid="late-attempt-notice"]')).toBeNull();
  });
});
