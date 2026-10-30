import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideEnglishI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { InventoryLinkComponent, STUDENT_INVENTORY_PATH } from './inventory-link.component';

/** Stands in for the inventory page so the router has somewhere to land. */
@Component({ template: '' })
class InventoryStubPage {}

describe('InventoryLinkComponent', () => {
  let fixture: ComponentFixture<InventoryLinkComponent>;
  afterEach(() => vi.restoreAllMocks());

  async function setUp(language: 'es' | 'en' = 'es'): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [InventoryLinkComponent],
      providers: [
        language === 'es' ? provideSpanishI18n() : provideEnglishI18n(),
        provideRouter([{ path: STUDENT_INVENTORY_PATH.slice(1), component: InventoryStubPage }]),
      ],
    }).compileComponents();
  }

  function render(courseId: string): void {
    fixture = TestBed.createComponent(InventoryLinkComponent);
    fixture.componentRef.setInput('courseId', courseId);
    fixture.detectChanges();
  }

  function link(): HTMLAnchorElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a.inventory-link',
    );
  }

  describe('with a course', () => {
    beforeEach(() => setUp());

    it('points to the student inventory carrying the course as the `course` query param', () => {
      render('cohort-7');

      expect(link()?.getAttribute('href')).toBe('/roadmap/student/inventory?course=cohort-7');
    });

    it('keeps the active organization when entering the inventory', () => {
      vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(
        '/o/tup/roadmap/play/cohort-7',
      );
      render('cohort-7');

      expect(link()?.getAttribute('href')).toBe('/o/tup/roadmap/student/inventory?course=cohort-7');
    });

    it('encodes a course id with reserved characters so the page reads it back intact', () => {
      render('2026 P4/1W1');

      const href = link()!.getAttribute('href')!;
      const query = new URLSearchParams(href.slice(href.indexOf('?')));

      expect(href.startsWith(`${STUDENT_INVENTORY_PATH}?`)).toBe(true);
      expect(query.get('course')).toBe('2026 P4/1W1');
    });

    it('follows the course when the consumer changes it', () => {
      render('cohort-7');
      fixture.componentRef.setInput('courseId', 'cohort-9');
      fixture.detectChanges();

      expect(link()?.getAttribute('href')).toBe('/roadmap/student/inventory?course=cohort-9');
    });

    it('carries only the explicit roadmap and group selection', () => {
      render('cohort-7');
      fixture.componentRef.setInput('worldContext', {
        roadmap: 'r-2',
        group: 'g-1',
        returnTo: 'https://outside.invalid',
        course: 'wrong',
      });
      fixture.detectChanges();
      const url = TestBed.inject(Router).parseUrl(link()!.getAttribute('href')!);
      expect(url.queryParams).toEqual({ course: 'cohort-7', roadmap: 'r-2', group: 'g-1' });
    });

    it('removes an old selection when the consumer returns to the primary roadmap', () => {
      render('cohort-7');
      fixture.componentRef.setInput('worldContext', { roadmap: 'r-2', group: 'g-1' });
      fixture.detectChanges();
      fixture.componentRef.setInput('worldContext', undefined);
      fixture.detectChanges();
      expect(link()?.getAttribute('href')).toBe('/roadmap/student/inventory?course=cohort-7');
    });

    it('navigates to the inventory of that course when activated', async () => {
      render('cohort-7');

      link()!.click();
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/roadmap/student/inventory?course=cohort-7');
    });
  });

  describe('accessibility', () => {
    it('is a real link reachable with the keyboard', async () => {
      await setUp();
      render('cohort-7');

      const anchor = link()!;
      anchor.focus();

      expect(anchor.tagName).toBe('A');
      expect(anchor.tabIndex).toBeGreaterThanOrEqual(0);
      expect(document.activeElement).toBe(anchor);
    });

    it('takes its accessible name from the visible translated label, not from the icon', async () => {
      await setUp();
      render('cohort-7');

      const icon = link()!.querySelector('generic-icon');

      expect(link()!.textContent?.trim()).toBe('Inventario');
      expect(link()!.hasAttribute('aria-label')).toBe(false);
      expect(icon?.querySelector('[role="img"]')).toBeNull();
    });

    it('shows the English label when the session is in English', async () => {
      await setUp('en');
      render('cohort-7');

      expect(link()!.textContent?.trim()).toBe('Inventory');
    });
  });

  describe('without a course', () => {
    beforeEach(() => setUp());

    it('renders nothing instead of opening the "pick a course" state of the inventory', () => {
      render('');

      expect(link()).toBeNull();
      expect((fixture.nativeElement as HTMLElement).querySelector('a')).toBeNull();
    });

    it('appears once the course id arrives', () => {
      render('');
      fixture.componentRef.setInput('courseId', 'cohort-7');
      fixture.detectChanges();

      expect(link()?.getAttribute('href')).toBe('/roadmap/student/inventory?course=cohort-7');
    });
  });
});
