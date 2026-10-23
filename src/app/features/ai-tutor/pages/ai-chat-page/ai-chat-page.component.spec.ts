import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AiTutorService } from '../../data-access/ai-tutor.service';
import { AiChatPageComponent } from './ai-chat-page.component';

describe('AiChatPageComponent mascot', () => {
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const value = signal<unknown[] | undefined>([]);

  const render = (): ComponentFixture<AiChatPageComponent> => {
    const fixture = TestBed.createComponent(AiChatPageComponent);
    fixture.detectChanges();
    return fixture;
  };

  const mood = (fixture: ComponentFixture<AiChatPageComponent>): string | null | undefined =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-mood]')?.getAttribute('data-mood');

  beforeEach(() => {
    loading.set(false);
    error.set(undefined);
    value.set([]);
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        {
          provide: AiTutorService,
          useValue: {
            items: { isLoading: loading, error, value, reload: (): boolean => true },
          },
        },
      ],
    });
  });

  it('rests while the tutor is ready', () => {
    expect(mood(render())).toBe('idle');
  });

  it('thinks while the tutor loads', () => {
    loading.set(true);
    expect(mood(render())).toBe('thinking');
  });

  it('is startled when the tutor fails', () => {
    error.set(new Error('503'));
    expect(mood(render())).toBe('oops');
  });

  it('follows the state of the tutor without being recreated', () => {
    loading.set(true);
    const fixture = render();
    const robot = (fixture.nativeElement as HTMLElement).querySelector('app-mascot');

    loading.set(false);
    error.set(new Error('503'));
    fixture.detectChanges();

    expect(mood(fixture)).toBe('oops');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-mascot')).toBe(robot);
  });

  it('tells the user a challenge is the topic without showing its id', () => {
    const fixture = TestBed.createComponent(AiChatPageComponent);
    fixture.componentRef.setInput('challengeId', '3fa85f64-5717-4562-b3fc-2c963f66afa6');
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('desafío');
    expect(text).not.toContain('3fa85f64');
  });

  it('shows no challenge context when the route carries none', () => {
    expect((render().nativeElement as HTMLElement).querySelector('.context')).toBeNull();
  });

  it('hides the decorative robot from assistive technology', () => {
    const svg = (render().nativeElement as HTMLElement).querySelector('app-mascot svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps the heading as the only title of the page', () => {
    const host = render().nativeElement as HTMLElement;
    expect(host.querySelectorAll('h2')).toHaveLength(1);
    expect(host.querySelector('h2')?.textContent).toContain('Tutor IA');
  });
});
