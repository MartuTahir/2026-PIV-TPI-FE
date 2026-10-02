import { ChangeDetectionStrategy, Component } from '@angular/core';

import { GenericCallout } from '@2026-p4-fe/ui';

/**
 * Blocking notice shown when a practical attempt is opened from a mobile
 * device. The resolution space is desktop-only, so no partial workspace is
 * presented.
 */
@Component({
  selector: 'app-desktop-only-notice',
  imports: [GenericCallout],
  template: `
    <generic-callout tone="red" title="Requiere una computadora">
      <p>Los desafíos prácticos se resuelven en un espacio de trabajo de escritorio.</p>
      <p>Abrí este intento desde una computadora para continuar.</p>
    </generic-callout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesktopOnlyNoticeComponent {}
