import { type Mock, vi } from 'vitest';
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import {
  revealAdvancedSettings,
  type SectionToggle,
  toggleAllSections,
} from './advanced-settings.util';

describe('advanced settings helpers', () => {
  describe('toggleAllSections', () => {
    interface FormSpy extends SectionToggle {
      collapseAll: Mock<() => void>;
      expandAll: Mock<() => void>;
    }

    function form(open: boolean): FormSpy {
      return {
        allOpen: () => open,
        collapseAll: vi.fn<() => void>(),
        expandAll: vi.fn<() => void>(),
      };
    }

    it('expands every group when some are closed', () => {
      const target = form(false);

      toggleAllSections(target);

      expect(target.expandAll).toHaveBeenCalledTimes(1);
      expect(target.collapseAll).not.toHaveBeenCalled();
    });

    it('collapses every group when all are open', () => {
      const target = form(true);

      toggleAllSections(target);

      expect(target.collapseAll).toHaveBeenCalledTimes(1);
      expect(target.expandAll).not.toHaveBeenCalled();
    });

    it('does nothing while the form is not rendered', () => {
      expect(() => toggleAllSections(undefined)).not.toThrow();
    });
  });

  describe('revealAdvancedSettings', () => {
    function hostWithTarget(): {
      host: HTMLElement;
      scroll: Mock<(options: ScrollIntoViewOptions) => void>;
    } {
      const host = document.createElement('div');
      const target = document.createElement('div');
      target.id = 'challenge-advanced-settings';
      const scroll = vi.fn<(options: ScrollIntoViewOptions) => void>();
      target.scrollIntoView = scroll;
      host.appendChild(target);
      return { host, scroll };
    }

    function reduceMotion(reduced: boolean): void {
      // jsdom has no matchMedia: define it for the test and remove it afterwards.
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: () => ({ matches: reduced }) as MediaQueryList,
      });
    }

    afterEach(() => {
      Reflect.deleteProperty(window, 'matchMedia');
    });

    it('scrolls smoothly once the settings are rendered', () => {
      reduceMotion(false);
      const { host, scroll } = hostWithTarget();

      revealAdvancedSettings(host, TestBed.inject(Injector));
      expect(scroll).not.toHaveBeenCalled();
      TestBed.tick();

      expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    });

    it('does not animate when the user asked to reduce motion', () => {
      reduceMotion(true);
      const { host, scroll } = hostWithTarget();

      revealAdvancedSettings(host, TestBed.inject(Injector));
      TestBed.tick();

      expect(scroll).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    });

    it('stays quiet when the settings are not in the host', () => {
      const host = document.createElement('div');

      revealAdvancedSettings(host, TestBed.inject(Injector));

      expect(() => TestBed.tick()).not.toThrow();
    });
  });
});
