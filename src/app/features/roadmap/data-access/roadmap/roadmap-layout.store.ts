import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { EdgeCustomRoute, EdgeSide } from '../../domain/map-layout/edge-custom-route';
import type { RegionOffset } from '../../domain/map-layout/manual-map-layout';
import {
  layoutDocument,
  layoutMaps,
  type LayoutEdgeIdentity,
  type RoadmapLayoutDocument,
} from '../../domain/roadmap-layout.models';
import { RoadmapDataPort } from './roadmap-data.port';

/** Shared layout with a browser fallback until the roadmap layout endpoints are live. */
@Injectable()
export class RoadmapLayoutStore {
  private readonly port = inject(RoadmapDataPort, { optional: true });
  private readonly destroy = inject(DestroyRef);
  readonly regionOffsets = signal<ReadonlyMap<string, RegionOffset>>(new Map());
  readonly edgeRoutes = signal<ReadonlyMap<string, EdgeCustomRoute>>(new Map());
  private identities: ReadonlyMap<string, LayoutEdgeIdentity> = new Map();
  private roadmapId = '';
  private key = '';
  private canWrite = false;
  private etag: string | null = null;
  private remote = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private revision = 0;
  private generation = 0;
  private saving = false;
  private activeSave: Promise<void> | null = null;
  private missing = false;
  private migrating = false;

  constructor() {
    this.destroy.onDestroy(() => {
      if (this.timer) clearTimeout(this.timer);
      this.generation++;
    });
  }

  configure(
    id: string,
    key: string,
    canWrite: boolean,
    identities: ReadonlyMap<string, LayoutEdgeIdentity>,
  ): void {
    this.identities = identities;
    this.canWrite = canWrite;
    if (id === this.roadmapId && key === this.key) {
      if (
        this.missing &&
        canWrite &&
        !this.migrating &&
        (this.regionOffsets().size || this.edgeRoutes().size)
      )
        void this.migrate(this.generation);
      return;
    }
    if (this.timer) clearTimeout(this.timer);
    this.roadmapId = id;
    this.key = key;
    this.etag = null;
    this.remote = false;
    this.missing = false;
    this.revision = 0;
    const generation = ++this.generation;
    this.regionOffsets.set(this.readMap<RegionOffset>(key));
    this.edgeRoutes.set(this.readRoutes(key ? `${key}.routes` : ''));
    if (id && this.port) void this.load(generation);
  }

  private readMap<T>(key: string): ReadonlyMap<string, T> {
    if (!key || typeof localStorage === 'undefined') return new Map();
    try {
      const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      return new Map(
        Array.isArray(value)
          ? value.filter(
              e => Array.isArray(e) && typeof e[0] === 'string' && e[1] && typeof e[1] === 'object',
            )
          : [],
      );
    } catch {
      return new Map();
    }
  }

  private readRoutes(key: string): ReadonlyMap<string, EdgeCustomRoute> {
    type Legacy = Partial<EdgeCustomRoute> & { sourceSide?: EdgeSide; targetSide?: EdgeSide };
    return new Map(
      [...this.readMap<Legacy>(key)].map(([id, route]) => [
        id,
        {
          sourceAnchor: route.sourceAnchor ?? { side: route.sourceSide ?? 'right', t: 0.5 },
          targetAnchor: route.targetAnchor ?? { side: route.targetSide ?? 'left', t: 0.5 },
          waypoints: route.waypoints ?? [],
        },
      ]),
    );
  }

  private async load(generation: number): Promise<void> {
    try {
      const result = await firstValueFrom(this.port!.loadLayout(this.roadmapId));
      if (generation !== this.generation) return;
      if (result) {
        this.etag = result.etag;
        this.remote = true;
        if (this.revision === 0) {
          const maps = layoutMaps(result.document);
          this.regionOffsets.set(maps.offsets);
          this.edgeRoutes.set(maps.routes);
        } else this.schedule();
      } else {
        this.missing = true;
        if (this.canWrite && (this.regionOffsets().size || this.edgeRoutes().size))
          await this.migrate(generation);
      }
    } catch {
      /* Keep local data when the endpoint is unavailable. */
    }
  }

  private document(): RoadmapLayoutDocument {
    return layoutDocument(this.regionOffsets(), this.edgeRoutes(), this.identities);
  }

  private async migrate(generation: number): Promise<void> {
    const document = this.document();
    // Never delete a legacy route that cannot yet be represented by the shared contract.
    if (
      document.edges.length !== this.edgeRoutes().size ||
      document.regions.length !== this.regionOffsets().size
    )
      return;
    const revision = this.revision;
    this.migrating = true;
    try {
      const result = await firstValueFrom(this.port!.saveLayout(this.roadmapId, document, '*'));
      if (generation !== this.generation) return;
      this.etag = result.etag;
      this.remote = true;
      this.missing = false;
      if (revision === this.revision) this.clearLocal();
      else this.schedule();
    } catch {
      /* A failed migration must retain all local data. */
    } finally {
      this.migrating = false;
    }
  }

  setOffsets(offsets: ReadonlyMap<string, RegionOffset>): void {
    if (!this.canWrite) return;
    this.regionOffsets.set(offsets);
    this.changed();
  }
  setRoutes(routes: ReadonlyMap<string, EdgeCustomRoute>): void {
    if (!this.canWrite) return;
    this.edgeRoutes.set(routes);
    this.changed();
  }
  private changed(): void {
    this.revision++;
    if (this.remote) this.schedule();
    else {
      this.writeLocal();
      if (this.missing && !this.migrating) {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          void this.migrate(this.generation);
        }, 600);
      }
    }
  }
  private schedule(): void {
    if (!this.canWrite || !this.remote) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.saving) {
        this.schedule();
        return;
      }
      const operation = this.save(this.generation);
      this.activeSave = operation;
      void operation.finally(() => {
        if (this.activeSave === operation) this.activeSave = null;
      });
    }, 600);
  }
  private async save(generation: number): Promise<void> {
    if (!this.port || !this.etag || !this.canWrite || generation !== this.generation) return;
    if (this.saving) {
      this.schedule();
      return;
    }
    this.saving = true;
    const revision = this.revision;
    const document = this.document();
    try {
      let result;
      try {
        result = await firstValueFrom(this.port.saveLayout(this.roadmapId, document, this.etag));
      } catch (error) {
        if (!error || typeof error !== 'object' || !('status' in error) || error.status !== 412)
          throw error;
        const latest = await firstValueFrom(this.port.loadLayout(this.roadmapId));
        if (!latest || generation !== this.generation) throw error;
        result = await firstValueFrom(this.port.saveLayout(this.roadmapId, document, latest.etag));
      }
      if (generation === this.generation) this.etag = result.etag;
    } catch {
      if (generation === this.generation) {
        this.remote = false;
        this.writeLocal();
      }
    } finally {
      this.saving = false;
      if (generation === this.generation && this.remote && revision !== this.revision)
        this.schedule();
    }
  }
  async reset(): Promise<void> {
    if (!this.canWrite) return;
    if (this.timer) clearTimeout(this.timer);
    const id = this.roadmapId,
      generation = this.generation;
    if (this.activeSave) await this.activeSave;
    if (generation !== this.generation || !this.canWrite) return;
    const etag = this.etag;
    this.regionOffsets.set(new Map());
    this.edgeRoutes.set(new Map());
    this.revision++;
    if (this.remote && etag && this.port) {
      try {
        try {
          await firstValueFrom(this.port.resetLayout(id, etag));
        } catch (error) {
          if (!error || typeof error !== 'object' || !('status' in error) || error.status !== 412)
            throw error;
          const latest = await firstValueFrom(this.port.loadLayout(id));
          if (!latest || generation !== this.generation) throw error;
          await firstValueFrom(this.port.resetLayout(id, latest.etag));
        }
        if (generation === this.generation) {
          this.remote = false;
          this.etag = null;
          this.missing = true;
          this.clearLocal();
        }
      } catch {
        if (generation === this.generation) {
          this.remote = false;
          this.writeLocal();
        }
      }
    } else this.clearLocal();
  }
  private writeLocal(): void {
    if (!this.key || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(this.key, JSON.stringify([...this.regionOffsets()]));
      localStorage.setItem(`${this.key}.routes`, JSON.stringify([...this.edgeRoutes()]));
    } catch {
      /* Session only. */
    }
  }
  private clearLocal(): void {
    if (!this.key || typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem(this.key);
      localStorage.removeItem(`${this.key}.edges`);
      localStorage.removeItem(`${this.key}.routes`);
    } catch {
      /* Session only. */
    }
  }
}
