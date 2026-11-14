import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../i18n/i18n-testing';
import { HelpStepImageService, HelpStepImageState } from '../help-step-image.service';
import { HelpStepImageComponent } from './help-step-image.component';

describe('HelpStepImageComponent', () => {
  it('shows loading, zones, and an accessible failure', () => {
    const sources = signal<ReadonlyMap<string, HelpStepImageState>>(
      new Map([['one', { status: 'loading' }]]),
    );
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(),
        { provide: HelpStepImageService, useValue: { sources, preload: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(HelpStepImageComponent);
    const image = {
      id: 'one',
      alt: 'Account menu',
      width: 800,
      height: 500,
      zones: [{ x: 10, y: 10, width: 20, height: 20 }],
    };
    fixture.componentRef.setInput('image', image);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-skeleton')).not.toBeNull();
    sources.set(new Map([['one', { status: 'ready', url: 'blob:test' }]]));
    fixture.detectChanges();
    expect(host.querySelectorAll('.zone').length).toBe(1);
    fixture.componentRef.setInput('image', { ...image, zones: [] });
    fixture.detectChanges();
    expect(host.querySelectorAll('.zone').length).toBe(0);
    sources.set(new Map([['one', { status: 'failed' }]]));
    fixture.detectChanges();
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toContain('Account menu');
  });
});
