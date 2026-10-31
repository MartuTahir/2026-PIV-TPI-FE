import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Icon file per catalog id; H2 reuses the SQL icon. */
const ICON_FILES: Readonly<Record<string, string>> = {
  java: 'java',
  csharp: 'csharp',
  javascript: 'javascript',
  typescript: 'typescript',
  angular: 'angular',
  'sql-query': 'sql-query',
  h2: 'sql-query',
};

/** Generic code icon for catalog technologies that have no logo yet. */
const FALLBACK_FILE = 'generic';

@Component({
  selector: 'app-technology-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <img class="icon" [src]="src()" alt="" aria-hidden="true" />
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: 24px;
      height: 24px;
    }
    .icon {
      display: block;
      width: 24px;
      height: 24px;
    }
  `,
})
export class TechnologyIconComponent {
  /** Catalog id of the technology, e.g. `java`. */
  readonly technologyId = input.required<string>();

  protected readonly src = computed(
    () => `assets/icons/tech/${ICON_FILES[this.technologyId()] ?? FALLBACK_FILE}.svg`,
  );
}
