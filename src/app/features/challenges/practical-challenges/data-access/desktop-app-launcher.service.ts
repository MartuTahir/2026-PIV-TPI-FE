import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { isPairingLink } from './assessment-pairing.service';

/**
 * Opens the desktop assessment app through its `tpi-assessment://` link. The operating system
 * hands the link to the app when it is installed; the page cannot know whether it did, so it
 * always shows the code for manual entry too (SWF-003).
 */
@Injectable({ providedIn: 'root' })
export class DesktopAppLauncher {
  private readonly document = inject(DOCUMENT);

  /**
   * Hands a pairing link to the operating system. Anything that is not a pairing link is ignored,
   * so the browser is never sent anywhere else.
   * @param launchUri link returned with the pairing code
   * @returns true when the link was handed over
   */
  launch(launchUri: string): boolean {
    if (!isPairingLink(launchUri)) {
      return false;
    }
    this.document.defaultView?.location.assign(launchUri);
    return true;
  }
}
