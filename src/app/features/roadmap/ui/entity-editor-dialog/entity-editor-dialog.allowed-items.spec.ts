import { ComponentFixture, TestBed } from '@angular/core/testing';
import es from '../../../../../assets/i18n/es.json';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
import { ITEM_EFFECTS, type ItemEffect } from '../../data-access/roadmap/roadmap.models';
import { itemOffer } from '../../testing/item-offer.fixtures';
import { EntityEditorDialogComponent, type EditorResult } from './entity-editor-dialog.component';

const SELECT_ALL = es.entityEditor.allowedItemsSelectAll;

/** A shield and an XP boost the challenge can restrict, plus a life the editor never lists. */
const COURSE_OFFERS: readonly CourseCatalogManageOffer[] = [
  itemOffer(1, 'SHIELD', { customName: 'Escudo de bronce' }),
  itemOffer(2, 'BOOST_XP', { customName: 'Poción de XP' }),
  itemOffer(3, 'LIFE', { customName: 'Vida extra' }),
];

describe('EntityEditorDialogComponent — allowed items of a challenge node', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openChallenge(
    options: {
      isNew?: boolean;
      initialItemEffects?: readonly ItemEffect[];
      itemOffers?: readonly CourseCatalogManageOffer[];
    } = {},
  ): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', options.isNew ?? true);
    fixture.componentRef.setInput('initialTitle', 'Parcial');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('initialChallengeId', '11111111-1111-1111-1111-111111111111');
    fixture.componentRef.setInput('initialItemEffects', options.initialItemEffects);
    fixture.componentRef.setInput('itemOffers', options.itemOffers ?? []);
    await fixture.whenStable();
    component.activeTab.set('availability');
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  /** Checkboxes rendered above the item list. */
  function bulkBoxes(): HTMLElement[] {
    const bulk = (fixture.nativeElement as HTMLElement).querySelector('.item-offers-bulk');
    return Array.from(bulk?.querySelectorAll<HTMLElement>('generic-checkbox') ?? []);
  }

  /** Native input of the "select all" checkbox. */
  function selectAllInput(): HTMLInputElement {
    const input = bulkBoxes()[0]?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (!input) throw new Error('The "select all" checkbox is not rendered');
    return input;
  }

  /** Ticks or unticks "select all" the way the teacher does, through its native input. */
  function clickSelectAll(): void {
    selectAllInput().click();
    fixture.detectChanges();
  }

  /** Checks or unchecks one item of the list by its visible name. */
  function clickItem(name: string): void {
    const box = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        '.item-offer generic-checkbox',
      ),
    ).find(candidate => candidate.textContent?.includes(name));
    const input = box?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (!input) throw new Error(`No item checkbox named ${name}`);
    input.click();
    fixture.detectChanges();
  }

  /** Item checkboxes currently ticked, without the bulk one. */
  function checkedItems(): number {
    return (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.item-offer input[type="checkbox"]:checked',
    ).length;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  describe('default selection', () => {
    it('allows every item on a new challenge with no list from the host', async () => {
      await openChallenge();

      expect(component.itemEffects()).toEqual([...ITEM_EFFECTS]);
      expect(checkedItems()).toBe(ITEM_EFFECTS.length);
      expect(saved().allowedItemEffects).toEqual([...ITEM_EFFECTS]);
    });

    it('ticks every course offer the challenge can restrict', async () => {
      await openChallenge({ itemOffers: COURSE_OFFERS });

      expect(checkedItems()).toBe(2);
      expect(component.allItemEffectsSelected()).toBe(true);
    });

    it('keeps the list a restored draft brings, even an empty one', async () => {
      await openChallenge({ initialItemEffects: [] });

      expect(component.itemEffects()).toEqual([]);
      expect(checkedItems()).toBe(0);
    });

    it('keeps the saved list of an existing challenge', async () => {
      await openChallenge({ isNew: false, initialItemEffects: ['ABSORB_FAILURE'] });

      expect(component.itemEffects()).toEqual(['ABSORB_FAILURE']);
    });

    it('opens an existing challenge without a saved list with no item allowed', async () => {
      await openChallenge({ isNew: false });

      expect(component.itemEffects()).toEqual([]);
    });
  });

  describe('"select all" checkbox', () => {
    it('is a single checkbox that always reads "select all"', async () => {
      await openChallenge();

      expect(bulkBoxes().map(box => box.textContent?.trim())).toEqual([SELECT_ALL]);

      clickSelectAll();

      expect(bulkBoxes().map(box => box.textContent?.trim())).toEqual([SELECT_ALL]);
    });

    it('starts ticked on a new challenge, where every item is', async () => {
      await openChallenge();

      expect(selectAllInput().checked).toBe(true);
    });

    it('is unticked when no item is ticked', async () => {
      await openChallenge({ initialItemEffects: [] });

      expect(selectAllInput().checked).toBe(false);
    });

    it('is unticked when only some items are ticked', async () => {
      await openChallenge({ initialItemEffects: ['XP_MULTIPLIER'] });

      expect(selectAllInput().checked).toBe(false);
    });

    it('unticks every item when the teacher unticks it', async () => {
      await openChallenge();

      clickSelectAll();

      expect(checkedItems()).toBe(0);
      expect(selectAllInput().checked).toBe(false);
      expect(saved().allowedItemEffects).toEqual([]);
    });

    it('ticks every item when the teacher ticks it with only some ticked', async () => {
      await openChallenge({ initialItemEffects: ['COIN_MULTIPLIER'] });

      clickSelectAll();

      expect(checkedItems()).toBe(ITEM_EFFECTS.length);
      expect(selectAllInput().checked).toBe(true);
      expect([...(saved().allowedItemEffects ?? [])].sort()).toEqual([...ITEM_EFFECTS].sort());
    });

    it('unticks itself as soon as the teacher unticks one item', async () => {
      await openChallenge({ itemOffers: COURSE_OFFERS });

      clickItem('Escudo de bronce');

      expect(selectAllInput().checked).toBe(false);
    });

    it('ticks itself once the teacher ticks the last item by hand', async () => {
      await openChallenge({ itemOffers: COURSE_OFFERS, initialItemEffects: ['XP_MULTIPLIER'] });

      clickItem('Escudo de bronce');

      expect(selectAllInput().checked).toBe(true);
    });
  });

  describe('with the course offers', () => {
    it('measures "all" against the offers on screen, not the whole catalog', async () => {
      await openChallenge({
        itemOffers: COURSE_OFFERS,
        initialItemEffects: ['ABSORB_FAILURE', 'XP_MULTIPLIER'],
      });

      expect(component.visibleItemEffects()).toEqual(['ABSORB_FAILURE', 'XP_MULTIPLIER']);
      expect(component.allItemEffectsSelected()).toBe(true);
    });

    it('lists an effect once when two offers share it', async () => {
      await openChallenge({
        itemOffers: [...COURSE_OFFERS, itemOffer(4, 'SHIELD', { customName: 'Escudo de plata' })],
      });

      expect(component.visibleItemEffects()).toEqual(['ABSORB_FAILURE', 'XP_MULTIPLIER']);
    });

    it('selects all without dropping an effect already allowed outside the offers', async () => {
      await openChallenge({ itemOffers: COURSE_OFFERS, initialItemEffects: ['COIN_MULTIPLIER'] });

      component.setAllItemEffects(true);

      expect([...component.itemEffects()].sort()).toEqual([...ITEM_EFFECTS].sort());
    });

    it('clears even the effects that no offer on screen shows', async () => {
      await openChallenge({ itemOffers: COURSE_OFFERS });

      component.setAllItemEffects(false);

      expect(component.itemEffects()).toEqual([]);
      expect(saved().allowedItemEffects).toEqual([]);
    });
  });
});
