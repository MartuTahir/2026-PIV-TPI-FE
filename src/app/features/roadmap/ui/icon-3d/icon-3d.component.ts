import { AfterViewInit, Component, ElementRef, OnDestroy, input, viewChild } from '@angular/core';
import * as THREE from 'three';

import type { IconKey } from '../../data-access/roadmap/roadmap.models';
import { ICON_CAMERA_POSITION, buildIconObject, orientIconForCamera } from './icon-3d-geometries';

/**
 * Static 3D render (Three.js, no animation loop) of one icon of the catalog — used by the
 * challenge icon picker (HU-43, T-43.3) so it matches the roadmap's 3D worlds instead of
 * pixel art. One WebGLRenderer per icon, disposed on destroy; renders once, not per frame.
 * Degrades to a blank canvas (no throw) where WebGL isn't available, e.g. jsdom in tests.
 */
@Component({
  selector: 'app-icon-3d',
  templateUrl: './icon-3d.component.html',
  styleUrl: './icon-3d.component.css',
})
export class Icon3dComponent implements AfterViewInit, OnDestroy {
  readonly iconKey = input.required<IconKey>();
  readonly size = input(32);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private renderer?: THREE.WebGLRenderer;

  ngAfterViewInit(): void {
    try {
      this.render();
    } catch {
      /* WebGL unavailable in this environment (e.g. jsdom in tests) — blank canvas, no crash. */
    }
  }

  ngOnDestroy(): void {
    this.renderer?.dispose();
  }

  private render(): void {
    const canvas = this.canvasRef().nativeElement;
    const size = this.size();

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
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

    const iconKey = this.iconKey();
    scene.add(orientIconForCamera(iconKey, buildIconObject(iconKey), ICON_CAMERA_POSITION));

    renderer.render(scene, camera);
  }
}
