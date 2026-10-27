import { Injectable, signal } from '@angular/core';

interface Progress {
  v: string[]; // finished attachments (Finish button)
  p: string[]; // tower challenges passed (moduleId)
  /**
   * ponytail: per-browser localStorage, upgrade to a backend field later.
   * Challenge nodes the student has opened/entered without an attempt.
   */
  o?: string[];
}

function migrate(raw: string | null): Progress {
  if (!raw) return { v: [], p: [], o: [] };
  try {
    const j = JSON.parse(raw) as Progress | string[];
    if (Array.isArray(j)) return { v: j, p: [], o: [] };
    return { v: j.v ?? [], p: j.p ?? [], o: j.o ?? [] };
  } catch {
    return { v: [], p: [], o: [] };
  }
}

@Injectable({ providedIn: 'root' })
export class VisitService {
  // Storage keys frozen (phase 5): renaming them would orphan saved progress.
  private k = (courseId: string): string => `educa.visited.${courseId}`;
  private readonly _change = signal(0);

  private read(courseId: string): Progress {
    try {
      return migrate(localStorage.getItem(this.k(courseId)));
    } catch {
      return { v: [], p: [], o: [] };
    }
  }

  private write(courseId: string, p: Progress): void {
    try {
      localStorage.setItem(this.k(courseId), JSON.stringify(p));
      this._change.update(n => n + 1);
    } catch {
      /* ignore */
    }
  }

  list(courseId: string): string[] {
    return this.read(courseId).v;
  }

  mark(courseId: string, id: string): string[] {
    const p = this.read(courseId);
    if (!p.v.includes(id)) {
      p.v.push(id);
      this.write(courseId, p);
    }
    return p.v;
  }

  passed(courseId: string): string[] {
    return this.read(courseId).p;
  }

  pass(courseId: string, nodeId: string): string[] {
    const p = this.read(courseId);
    if (!p.p.includes(nodeId)) {
      p.p.push(nodeId);
      this.write(courseId, p);
    }
    return p.p;
  }

  /**
   * ponytail: per-browser localStorage, upgrade to a backend field later.
   * Returns whether a challenge node has been opened/entered by the student.
   */
  isChallengeOpened(courseId: string, nodeId: string): boolean {
    this._change();
    return (this.read(courseId).o ?? []).includes(nodeId);
  }

  /**
   * ponytail: per-browser localStorage, upgrade to a backend field later.
   * Marks a challenge node as opened/entered by the student.
   */
  openChallenge(courseId: string, nodeId: string): string[] {
    const p = this.read(courseId);
    const opened = p.o ?? [];
    if (opened.includes(nodeId)) return opened;
    p.o = [...opened, nodeId];
    this.write(courseId, p);
    return p.o;
  }
}
