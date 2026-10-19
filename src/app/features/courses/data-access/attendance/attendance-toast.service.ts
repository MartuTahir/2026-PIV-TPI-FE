import { Injectable, inject } from '@angular/core';

import { ToastService } from '../../../../core/services/toast.service';

/**
 * Messages of the attendance module that tell a change was saved. There is only one on the screen:
 * a new one takes the place of the previous one instead of piling up over it.
 */
@Injectable({ providedIn: 'root' })
export class AttendanceToastService {
  private readonly toast = inject(ToastService);
  private lastId: string | undefined;

  /** Tells the professor something was saved, replacing the message still on the screen. */
  saved(message: string): void {
    if (this.lastId !== undefined) this.toast.dismiss(this.lastId);
    this.lastId = this.toast.success(message);
  }
}
