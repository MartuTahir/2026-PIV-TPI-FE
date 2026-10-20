import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { InvitationCodeChipComponent } from './invitation-code-chip.component';

describe('InvitationCodeChipComponent', () => {
  let fixture: ComponentFixture<InvitationCodeChipComponent>;
  let component: InvitationCodeChipComponent;
  let host: HTMLElement;

  function render(code: string, layout: 'inline' | 'box' = 'inline'): void {
    fixture.componentRef.setInput('code', code);
    fixture.componentRef.setInput('layout', layout);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InvitationCodeChipComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(InvitationCodeChipComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
  });

  it('shows the code with its caption and copy button', () => {
    render('FRONT-2026');

    expect(host.querySelector('.invitation-code')?.textContent).toContain('FRONT-2026');
    expect(host.textContent).toContain('Copiar');
  });

  it('labels only the framed box for screen readers', () => {
    render('FRONT-2026', 'inline');
    expect(host.querySelector('.invitation')?.getAttribute('aria-label')).toBeNull();

    render('FRONT-2026', 'box');
    expect(host.classList).toContain('box');
    expect(host.querySelector('.invitation')?.getAttribute('aria-label')).toBeTruthy();
  });

  it('copies the code to the clipboard', async () => {
    render('FRONT-2026');
    let copiedText = '';
    // defineProperty and not assign: another spec of the same run may leave clipboard read-only.
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (text: string) => {
          copiedText = text;
          return Promise.resolve();
        },
      },
      configurable: true,
    });

    await component.copy();

    expect(copiedText).toBe('FRONT-2026');
    expect(component.copied()).toBe(true);
  });

  it('handles a clipboard failure gracefully', async () => {
    render('FRONT-2026');
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('Permission denied')) },
      configurable: true,
    });

    await component.copy();

    expect(component.copied()).toBe(false);
  });

  it('does nothing without a code', async () => {
    render('');

    await component.copy();

    expect(component.copied()).toBe(false);
  });
});
