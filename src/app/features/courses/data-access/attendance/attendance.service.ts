import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import {
  AttendanceAlertLevel,
  AttendanceClaim,
  AttendanceClass,
  AttendanceClassDetail,
  AttendanceHistory,
  AttendanceLive,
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

/** Data-access boundary of the attendance module. */
@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly http = inject(HttpGenericService);

  /** Settings and statuses of a cohort. The backend creates the defaults on first access. */
  settings(cohortId: () => string | undefined): HttpResourceRef<AttendanceSettings | undefined> {
    return this.http.resource<AttendanceSettings>(() => {
      const id = cohortId();
      return id ? `${this.cohortUrl(id)}/settings` : undefined;
    });
  }

  updateSettings(
    cohortId: string,
    request: UpdateAttendanceSettingsRequest,
  ): Observable<AttendanceSettings> {
    return this.http.put<AttendanceSettings, UpdateAttendanceSettingsRequest>(
      `${this.cohortUrl(cohortId)}/settings`,
      request,
    );
  }

  createStatus(
    cohortId: string,
    request: CreateAttendanceStatusRequest,
  ): Observable<AttendanceStatus> {
    return this.http.post<AttendanceStatus, CreateAttendanceStatusRequest>(
      `${this.cohortUrl(cohortId)}/statuses`,
      request,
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
    );
  }

  deleteStatus(cohortId: string, statusId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.cohortUrl(cohortId)}/statuses/${encodeURIComponent(statusId)}`,
    );
  }

  /** Classes of a cohort on a given day (`YYYY-MM-DD`); used to detect an existing one. */
  classesOfDay(cohortId: string, date: string): Observable<AttendanceClass[]> {
    return this.http.get<AttendanceClass[]>(
      `${this.cohortUrl(cohortId)}/classes?date=${encodeURIComponent(date)}`,
    );
  }

  createClass(
    cohortId: string,
    request: CreateAttendanceClassRequest,
  ): Observable<AttendanceClass> {
    return this.http.post<AttendanceClass, CreateAttendanceClassRequest>(
      `${this.cohortUrl(cohortId)}/classes`,
      request,
    );
  }

  /** A class with its roster. */
  classDetail(
    classId: () => string | undefined,
  ): HttpResourceRef<AttendanceClassDetail | undefined> {
    return this.http.resource<AttendanceClassDetail>(() => {
      const id = classId();
      return id ? `/course/attendance/classes/${encodeURIComponent(id)}` : undefined;
    });
  }

  /** Overwrites the given marks and returns the class as it stays. */
  saveRecords(
    classId: string,
    records: AttendanceRecordInput[],
  ): Observable<AttendanceClassDetail> {
    return this.http.put<AttendanceClassDetail, { records: AttendanceRecordInput[] }>(
      `/course/attendance/classes/${encodeURIComponent(classId)}/records`,
      { records },
    );
  }

  /** Students by classes matrix with the metrics of the cohort. */
  history(cohortId: () => string | undefined): HttpResourceRef<AttendanceHistory | undefined> {
    return this.http.resource<AttendanceHistory>(() => {
      const id = cohortId();
      return id ? `${this.cohortUrl(id)}/history` : undefined;
    });
  }

  closeClass(classId: string): Observable<AttendanceClass> {
    return this.http.post<AttendanceClass, Record<string, never>>(
      `${this.classUrl(classId)}/close`,
      {},
    );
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

  /** Live state of a QR class; the front polls it while the class is open. */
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
    return this.http.post<void, { classId: string; token: string }>(
      '/course/public/attendance/claims',
      { classId, token },
    );
  }

  /** Class of the ticket cookie, for the confirmation screen. It registers nothing. */
  currentClaim(): Observable<AttendanceClaim> {
    return this.http.get<AttendanceClaim>('/course/attendance/claim');
  }

  /** Registers the attendance of the signed-in student. */
  confirm(): Observable<AttendanceClaim> {
    return this.http.post<AttendanceClaim, Record<string, never>>('/course/attendance/confirm', {});
  }

  private classUrl(classId: string): string {
    return `/course/attendance/classes/${encodeURIComponent(classId)}`;
  }

  private cohortUrl(cohortId: string): string {
    return `/course/course-cohorts/${encodeURIComponent(cohortId)}/attendance`;
  }
}
