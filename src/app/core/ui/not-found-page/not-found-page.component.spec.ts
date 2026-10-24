import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../i18n/i18n-testing';
import { NotFoundPageComponent } from './not-found-page.component';

describe('NotFoundPageComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('explains the page does not exist and offers a way back to the dashboard', async () => {
    TestBed.configureTestingModule({
      imports: [NotFoundPageComponent],
      providers: [provideRouter([]), provideFakeI18n()],
    });
    const fixture = TestBed.createComponent(NotFoundPageComponent);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('errors.notFound.title');
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/dashboard');
  });
});
