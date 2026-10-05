import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { ArcadeTone, GenericBadge, GenericIcon, GenericIconName } from '@2026-p4-fe/ui';

import { BaseTemplate } from '../../data-access/catalog-manage.models';
import { describeItemType } from '../../data-access/offer-effect.text';
import { ITEM_ICON, ITEM_TONE } from '../offer-form/offer-item-visuals';

/**
 * Grid of square cards to pick the base template of a new offer (US-945).
 * Presentational component: shows the templates and emits the picked id.
 */
@Component({
  selector: 'app-template-picker',
  standalone: true,
  imports: [GenericBadge, GenericIcon],
  template: `
    <div class="template-cards-grid" role="radiogroup" aria-label="Plantilla base">
      @for (template of templates(); track template.templateId) {
        <!-- A native radio per card keeps one tab stop and arrow-key navigation. -->
        <label
          class="template-card"
          [class.selected]="selectedId() === template.templateId"
          [attr.data-tone]="templateTone(template)"
        >
          <input
            type="radio"
            class="visually-hidden"
            name="offer-base-template"
            [value]="template.templateId"
            [checked]="selectedId() === template.templateId"
            (change)="templateSelect.emit(template.templateId)"
          />
          <span class="template-card-top">
            <span class="template-card-icon-box">
              <generic-icon [name]="templateIcon(template)" [size]="28" />
            </span>
            @if (selectedId() === template.templateId) {
              <span class="template-check-pill" aria-hidden="true">
                <generic-icon name="check" [size]="12" />
              </span>
            }
          </span>

          <span class="template-card-body">
            <span class="template-card-title">{{ template.name }}</span>
            <generic-badge [tone]="templateTone(template)" appearance="solid" size="sm">
              {{ describeItemType(template.itemType) }}
            </generic-badge>
          </span>
        </label>
      }
    </div>
  `,
  styles: `
    .template-cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
      gap: 1rem;
    }

    .template-card {
      --card-tone: var(--accent-secondary);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      aspect-ratio: 1 / 1;
      min-height: 140px;
      padding: 0.85rem 0.5rem;
      background: var(--bg-surface-alt);
      border: 2px solid var(--border-subtle);
      border-radius: 6px;
      cursor: pointer;
      position: relative;
      text-align: center;
      font-family: inherit;
      transition:
        transform 0.15s ease,
        border-color 0.15s ease,
        box-shadow 0.15s ease,
        background 0.15s ease;
    }

    .template-card[data-tone='magenta'] {
      --card-tone: var(--accent-primary);
    }

    .template-card[data-tone='gold'] {
      --card-tone: var(--accent-gold);
    }

    .template-card[data-tone='green'] {
      --card-tone: var(--accent-success);
    }

    .template-card:hover {
      border-color: var(--card-tone);
      background: color-mix(in srgb, var(--card-tone) 8%, var(--bg-surface-alt));
      transform: translateY(-2px);
    }

    .template-card:has(:focus-visible) {
      outline: 2px solid var(--card-tone);
      outline-offset: 2px;
    }

    .template-card.selected {
      border-color: var(--card-tone);
      background: color-mix(in srgb, var(--card-tone) 16%, var(--bg-surface));
      box-shadow: 0 0 12px color-mix(in srgb, var(--card-tone) 35%, transparent);
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    .template-card-top {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      position: relative;
    }

    .template-card-icon-box {
      display: grid;
      place-items: center;
      width: 2.85rem;
      height: 2.85rem;
      border-radius: 4px;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      color: var(--card-tone);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
    }

    .template-card.selected .template-card-icon-box {
      border-color: var(--card-tone);
      box-shadow: 0 0 8px color-mix(in srgb, var(--card-tone) 40%, transparent);
    }

    .template-check-pill {
      position: absolute;
      top: -0.25rem;
      right: 0.25rem;
      display: grid;
      place-items: center;
      width: 1.25rem;
      height: 1.25rem;
      border-radius: 50%;
      background: var(--card-tone);
      color: var(--bg-surface);
    }

    .template-card-body {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.35rem;
      width: 100%;
    }

    .template-card-title {
      font-family: var(--font-retro), sans-serif;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--text-primary);
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplatePickerComponent {
  readonly templates = input<BaseTemplate[]>([]);
  /** Id of the picked template, or an empty string when none is picked yet. */
  readonly selectedId = input('');
  readonly templateSelect = output<string>();

  templateIcon(template: BaseTemplate): GenericIconName {
    return ITEM_ICON[template.itemType] ?? 'chest';
  }

  templateTone(template: BaseTemplate): ArcadeTone {
    return ITEM_TONE[template.itemType] ?? 'neutral';
  }

  protected readonly describeItemType = describeItemType;
}
