import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { PairingCode } from '../../data-access/assessment-pairing.models';
import { LaunchVmFlowComponent } from './launch-vm-flow.component';

const pairingCode: PairingCode = {
  code: '7KQ2-M9XP',
  expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  launchUri: 'tpi-assessment://pair?code=7KQ2-M9XP',
};

describe('LaunchVmFlowComponent', () => {
  let fixture: ComponentFixture<LaunchVmFlowComponent>;

  it('shows the manual-entry notice below a code that cannot be copied', async () => {
    await TestBed.configureTestingModule({
      imports: [LaunchVmFlowComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(LaunchVmFlowComponent);
    fixture.componentRef.setInput('state', 'live');
    fixture.componentRef.setInput('code', pairingCode);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const pairCode = host.querySelector<HTMLElement>('[data-testid="pair-code"]')!;
    const codeBlock = pairCode.querySelector<HTMLElement>('generic-code-block')!;
    const notice = pairCode.querySelector<HTMLElement>('[data-testid="no-paste-notice"]')!;

    expect(codeBlock).not.toBeNull();
    expect(codeBlock.nextElementSibling).toBe(notice);
    expect(codeBlock.querySelector('button')).toBeNull();
    expect(notice.textContent).toContain('Escribí el código a mano');
    expect(notice.textContent).toContain('no se puede copiar ni pegar');
  });
});
