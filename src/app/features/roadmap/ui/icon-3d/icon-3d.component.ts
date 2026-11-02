import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';
import * as THREE from 'three';

import { releaseRenderer } from '../../../../core/three/release-renderer';

import {
  ICON_CAMERA_POSITION,
  buildIconObject,
  orientIconForCamera,
  type RoadmapIconKey,
} from './icon-3d-geometries';

/** Cache of rendered 2D icon canvases to prevent WebGL context exhaustion across rapid toggles. */
const ICON_CACHE = new Map<string, HTMLCanvasElement>();

/**
 * Static 3D render (Three.js, no animation loop) of one icon of the catalog — used by the
 * challenge icon picker (HU-43, T-43.3) so it matches the roadmap's 3D worlds instead of
 * pixel art. Disposed cleanly on destroy with forced context loss, and cached on 2D canvas
 * to prevent browser WebGL context exhaustion when toggling panels.
 * Degrades to a blank canvas (no throw) where WebGL isn't available, e.g. jsdom in tests.
 */
@Component({
  selector: 'app-icon-3d',
  templateUrl: './icon-3d.component.html',
  styleUrl: './icon-3d.component.css',
})
export class Icon3dComponent implements AfterViewInit, OnDestroy {
  readonly iconKey = input.required<RoadmapIconKey>();
  readonly size = input(32);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private renderer?: THREE.WebGLRenderer;
  /** Set once the canvas exists, so the effect below never draws before AfterViewInit. */
  private readonly viewReady = signal(false);

  constructor() {
    // The icon and its size are inputs: a picker that swaps them has to repaint, not only the
    // first render. Without this the canvas kept the icon it was created with.
    effect(() => {
      this.iconKey();
      this.size();
      if (!this.viewReady()) return;
      try {
        this.render();
      } catch {
        /* WebGL unavailable — blank canvas, no crash. */
      }
    });
  }

  ngAfterViewInit(): void {
    this.viewReady.set(true);
    try {
      this.render();
    } catch {
      /* WebGL unavailable in this environment (e.g. jsdom in tests) — blank canvas, no crash. */
    }
  }

  ngOnDestroy(): void {
    if (this.renderer) {
      try {
        releaseRenderer(this.renderer);
      } catch {
        // Ignored on teardown
      }
      this.renderer = undefined;
    }
  }

  private render(): void {
    const canvas = this.canvasRef().nativeElement;
    const size = this.size();
    const iconKey = this.iconKey();
    const cacheKey = `${iconKey}_${size}`;

    const cached = ICON_CACHE.get(cacheKey);
    if (cached) {
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(cached, 0, 0);
      return;
    }

    // One renderer per instance, reused: creating a new one on every icon change leaked a WebGL
    // context each time, and browsers cap them (after that the canvas falls back to software).
    const renderer =
      this.renderer ?? new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(size, size, false);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10);
    camera.position.copy(ICON_CAMERA_POSITION);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(2, 3, 2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.3);
    fill.position.set(-2, -1, -1);
    scene.add(fill);

    scene.add(orientIconForCamera(iconKey, buildIconObject(iconKey), ICON_CAMERA_POSITION));

    renderer.render(scene, camera);

    // The scene is rebuilt per icon: release its geometry and materials so the cache — not the GPU —
    // is what keeps a rendered icon around.
    scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach(entry => entry.dispose());
      else material?.dispose();
    });

    try {
      const copy = document.createElement('canvas');
      copy.width = size;
      copy.height = size;
      const copyCtx = copy.getContext('2d');
      copyCtx?.drawImage(canvas, 0, 0);
      ICON_CACHE.set(cacheKey, copy);
    } catch {
      // Ignored if 2d context or draw fails
    }
  }
}
