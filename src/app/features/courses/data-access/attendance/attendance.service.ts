import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { environment } from '../../../../../environments/environment';

import {
  AttendanceAlertLevel,
  AttendanceClaim,
  AttendanceClass,
  AttendanceClassDetail,
  AttendanceHistory,
  AttendanceLive,
  AttendanceMyHistory,
  AttendanceRanking,
  AttendanceNetworkZone,
  AttendanceQrToken,
  AttendanceRecordInput,
  AttendanceResolveAction,
  AttendanceSettings,
  AttendanceStatus,
  CreateAttendanceClassRequest,
  CreateAttendanceStatusRequest,
  UpdateAttendanceSettingsRequest,
  UpdateAttendanceStatusRequest,
} from './attendance.models';

/** Context of a request whose failure the screen shows itself: no global toast. */
function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/** Data-access boundary of the attendance module. */
@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly http = inject(HttpGenericService);

  /** Settings and statuses of a cohort. The backend creates the defaults on first access. */
  settings(cohortId: () => string | undefined): HttpResourceRef<AttendanceSettings | undefined> {
    // Its readers (the attendance layout, the student progress for staff) show their own error.
    return this.http.resource<AttendanceSettings>(() => {
      const id = cohortId();
      return id ? this.read(`${this.cohortUrl(id)}/settings`, { quiet: true }) : undefined;
    });
  }

  updateSettings(
    cohortId: string,
    request: UpdateAttendanceSettingsRequest,
  ): Observable<AttendanceSettings> {
    // The settings and their statuses are only changed in the attendance settings page, which
    // shows every failure in its own callout: none of these writes raises the global toast.
    return this.http.put<AttendanceSettings, UpdateAttendanceSettingsRequest>(
      `${this.cohortUrl(cohortId)}/settings`,
      request,
      { context: quiet() },
    );
  }

  createStatus(
    cohortId: string,
    request: CreateAttendanceStatusRequest,
  ): Observable<AttendanceStatus> {
    return this.http.post<AttendanceStatus, CreateAttendanceStatusRequest>(
      `${this.cohortUrl(cohortId)}/statuses`,
      request,
      { context: quiet() },
    );
  }

  updateStatus(
    cohortId: string,
    statusId: string,
    request: UpdateAttendanceStatusRequest,
  ): Observable<AttendanceStatus> {
    return this.http.patch<AttendanceStatus, UpdateAttendanceStatusRequest>(
      `${this.cohortUrl(cohortId)}/statuses/${encodeURIComponent(statusId)}`,
      request,
      { context: quiet() },
    );
  }

  /**
   * Deletes a status; `force` removes it even if records carry it. Without it the page asks the
   * professor first when records carry the status. The page shows every failure itself.
   */
  deleteStatus(cohortId: string, statusId: string, force = false): Observable<void> {
    return this.http.delete<void>(
      `${this.cohortUrl(cohortId)}/statuses/${encodeURIComponent(statusId)}${force ? '?force=true' : ''}`,
      { context: quiet() },
    );
  }

  /** Classes of a cohort on a given day (`YYYY-MM-DD`); used to detect an existing one. */
  classesOfDay(cohortId: string, date: string): Observable<AttendanceClass[]> {
    // The start page shows the failure in its own callout.
    return this.http.get<AttendanceClass[]>(
      `${this.cohortUrl(cohortId)}/classes?date=${encodeURIComponent(date)}`,
      { context: quiet() },
    );
  }

  createClass(
    cohortId: string,
    request: CreateAttendanceClassRequest,
  ): Observable<AttendanceClass> {
    // The start page shows the failure in its own callout.
    return this.http.post<AttendanceClass, CreateAttendanceClassRequest>(
      `${this.cohortUrl(cohortId)}/classes`,
      request,
      { context: quiet() },
    );
  }

  /** A class with its roster. */
  classDetail(
    classId: () => string | undefined,
  ): HttpResourceRef<AttendanceClassDetail | undefined> {
    // Both readers (manual and QR attendance) show their own error state.
    return this.http.resource<AttendanceClassDetail>(() => {
      const id = classId();
      return id
        ? { url: `/course/attendance/classes/${encodeURIComponent(id)}`, context: quiet() }
        : undefined;
    });
  }

  /** Overwrites the given marks and returns the class as it stays. */
  saveRecords(
    classId: string,
    records: AttendanceRecordInput[],
    options: { quiet?: boolean } = {},
  ): Observable<AttendanceClassDetail> {
    // `quiet`: the screen shows the failure next to what was being saved.
    return this.http.put<AttendanceClassDetail, { records: AttendanceRecordInput[] }>(
      `/course/attendance/classes/${encodeURIComponent(classId)}/records`,
      { records },
      options.quiet ? { context: quiet() } : undefined,
    );
  }

  /**
   * Students by classes matrix with the metrics of the cohort. `quiet` skips the global error
   * toast, for screens that show the failure themselves.
   */
  history(
    cohortId: () => string | undefined,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<AttendanceHistory | undefined> {
    return this.http.resource<AttendanceHistory>(() => {
      const id = cohortId();
      return id ? this.read(`${this.cohortUrl(id)}/history`, options) : undefined;
    });
  }

  /** Classes of the cohort with the mark of the signed-in student; for students only. */
  myHistory(
    cohortId: () => string | undefined,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<AttendanceMyHistory | undefined> {
    return this.http.resource<AttendanceMyHistory>(() => {
      const id = cohortId();
      return id ? this.read(`${this.cohortUrl(id)}/me`, options) : undefined;
    });
  }

  /** A resource request, quiet when asked (a new context per request). */
  private read(url: string, { quiet }: { quiet?: boolean }): string | HttpResourceRequest {
    return quiet ? { url, context: new HttpContext().set(SKIP_ERROR_TOAST, true) } : url;
  }

  /** Students of the cohort ordered by attendance percent; for professors and students. */
  ranking(cohortId: () => string | undefined): HttpResourceRef<AttendanceRanking | undefined> {
    // The ranking page (staff and student) shows its own error state.
    return this.http.resource<AttendanceRanking>(() => {
      const id = cohortId();
      return id ? { url: `${this.cohortUrl(id)}/ranking`, context: quiet() } : undefined;
    });
  }

  /** Saves the general note about the absences of a student; a blank note removes it. */
  saveStudentObservation(
    cohortId: string,
    studentId: string,
    observation: string,
  ): Observable<void> {
    // Only the history page writes it, and it shows the failure in its feedback callout.
    return this.http.put<void, { observation: string }>(
      `${this.cohortUrl(cohortId)}/students/${encodeURIComponent(studentId)}/observation`,
      { observation },
      { context: quiet() },
    );
  }

  closeClass(classId: string): Observable<AttendanceClass> {
    return this.http.post<AttendanceClass, Record<string, never>>(
      `${this.classUrl(classId)}/close`,
      {},
    );
  }

  /**
   * Closes a class while the page is being left. The usual request would be cancelled with the
   * page, so this one is sent with keepalive and the session cookie; nobody waits for its answer.
   */
  closeClassOnExit(classId: string): void {
    if (typeof fetch !== 'function') return;
    fetch(`${environment.apiUrl}${this.classUrl(classId)}/close`, {
      method: 'POST',
      keepalive: true,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => undefined);
  }

  reopenClass(classId: string): Observable<AttendanceClass> {
    return this.http.post<AttendanceClass, Record<string, never>>(
      `${this.classUrl(classId)}/reopen`,
      {},
    );
  }

  /** Current QR token of an open QR class; ask again after `expiresInSeconds`. */
  qrToken(classId: string): Observable<AttendanceQrToken> {
    return this.http.get<AttendanceQrToken>(`${this.classUrl(classId)}/qr`);
  }

  /**
   * Live state of a QR class; the front polls it while the class is open. Quiet: the panel counts
   * the failed reads and shows its own warning, so a dropped connection is not also a toast.
   */
  live(
    classId: string,
    level?: AttendanceAlertLevel,
    network?: AttendanceNetworkZone,
  ): Observable<AttendanceLive> {
    const params = new URLSearchParams();
    if (level) params.set('level', level);
    if (network) params.set('network', network);
    const query = params.toString();
    return this.http.get<AttendanceLive>(
      `${this.classUrl(classId)}/live${query ? `?${query}` : ''}`,
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  resolveAlert(
    classId: string,
    alertId: string,
    action: AttendanceResolveAction,
    studentId?: string,
  ): Observable<void> {
    return this.http.post<void, { action: AttendanceResolveAction; studentId?: string }>(
      `${this.classUrl(classId)}/alerts/${encodeURIComponent(alertId)}/resolve`,
      { action, ...(studentId ? { studentId } : {}) },
    );
  }

  /** Anonymous: validates the scanned code and makes the server set the ticket cookie. */
  claim(classId: string, token: string): Observable<void> {
    // The scan page shows every failure of the claim flow itself (or the expired code).
    return this.http.post<void, { classId: string; token: string }>(
      '/course/public/attendance/claims',
      { classId, token },
      { context: quiet() },
    );
  }

  /** Class of the ticket cookie, for the confirmation screen. It registers nothing. */
  currentClaim(): Observable<AttendanceClaim> {
    return this.http.get<AttendanceClaim>('/course/attendance/claim', { context: quiet() });
  }

  /** Registers the attendance of the signed-in student. */
  confirm(): Observable<AttendanceClaim> {
    return this.http.post<AttendanceClaim, Record<string, never>>(
      '/course/attendance/confirm',
      {},
      { context: quiet() },
    );
  }

  private classUrl(classId: string): string {
    return `/course/attendance/classes/${encodeURIComponent(classId)}`;
  }

  private cohortUrl(cohortId: string): string {
    return `/course/course-cohorts/${encodeURIComponent(cohortId)}/attendance`;
  }
}
