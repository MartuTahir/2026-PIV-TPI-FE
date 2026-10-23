import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** Colors of the stage, resolved from the theme tokens by the component that owns it. */
export interface StageColors {
  /** Glowing rings of the platform, from the outer one in. */
  rings: THREE.Color[];
  /** Body of the platform. */
  base: THREE.Color;
  /** Light the platform throws up at the item. */
  glow: THREE.Color;
}

/** Reads the theme, so a model built in code takes its colors and fonts from the tokens. */
export interface StageTheme {
  /** The color a token holds, e.g. `--accent-danger-fill`. */
  color(token: string): THREE.Color;
  /** The font family a token holds, e.g. `--font-display`. */
  font(token: string): string;
}

/** Height of the top of the platform; a model stands on it. */
const PLATFORM_TOP = 0.16;

/** Height a model is scaled to, so any model fills the stage the same way. */
const MODEL_HEIGHT = 2;

/** Gap between the platform and the floating model at the lowest point of its float. */
const FLOAT_GAP = 0.12;

/** How far and how fast the model floats up and down: subtle, about 4 seconds a cycle. */
const FLOAT_AMPLITUDE = 0.05;
const FLOAT_SPEED = 1.5;

/** The camera looks slightly down at the platform, as a game item showcase does. */
const CAMERA_POSITION = new THREE.Vector3(0, 2.1, 5.4);
const CAMERA_TARGET = new THREE.Vector3(0, 1, 0);

/**
 * Three.js stage of one item: a platform with glowing rings, lights and, when the item has a
 * model, the model floating over it, turned with the mouse within limits. Owns every Three.js
 * object it creates and frees them all in `dispose()`. The animation frame only runs while a
 * model is shown, motion is allowed and the stage is on screen; otherwise it draws on demand.
 */
export class ItemStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  private readonly loader = new GLTFLoader();
  /** Holds the model; it is what floats, so the model keeps its own fitted position. */
  private readonly pivot = new THREE.Group();
  private readonly motion: boolean;
  private controls: OrbitControls | null = null;
  private model: THREE.Object3D | null = null;
  private frame = 0;
  private onScreen = true;
  /** Bumped on every load, so a slow load that was replaced never shows. */
  private loadId = 0;

  /**
   * @param canvas canvas the stage draws on; the caller keeps it in the page
   * @param colors platform and light colors, from the theme
   * @param motion whether the model may float (off with `prefers-reduced-motion`)
   * @throws when WebGL is not available; the caller shows its fallback then
   */
  constructor(canvas: HTMLCanvasElement, colors: StageColors, motion: boolean) {
    this.motion = motion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera.position.copy(CAMERA_POSITION);
    this.camera.lookAt(CAMERA_TARGET);
    this.addLights(colors);
    this.scene.add(buildPlatform(colors));
    this.scene.add(this.pivot);
  }

  /** Matches the drawing buffer to the size the canvas takes in the page. */
  resize(width: number, height: number): void {
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  /** Pauses the animation while the stage is scrolled out of view. */
  setOnScreen(onScreen: boolean): void {
    this.onScreen = onScreen;
    if (onScreen) this.play();
    else this.pause();
  }

  /**
   * Shows the model at `url` over the platform, or none with `null`.
   * @returns whether a model is shown now; `false` when there is none or it failed to load
   */
  async setModel(url: string | null): Promise<boolean> {
    const id = ++this.loadId;
    this.clearModel();
    if (!url) return false;
    let gltf: GLTF;
    try {
      gltf = await this.loader.loadAsync(url);
    } catch {
      return false;
    }
    if (id !== this.loadId) {
      disposeObject(gltf.scene);
      return false;
    }
    this.place(gltf.scene);
    return true;
  }

  /**
   * Shows an object built in code over the platform, or none with `null`. The stage owns it
   * from then on and frees it when it is replaced or the stage is disposed.
   */
  setObject(object: THREE.Object3D | null): void {
    this.loadId++;
    this.clearModel();
    if (object) this.place(object);
  }

  /** Frees the renderer, the controls and every geometry, material and texture of the scene. */
  dispose(): void {
    this.loadId++;
    this.pause();
    this.controls?.dispose();
    this.controls = null;
    disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private addLights(colors: StageColors): void {
    this.scene.add(new THREE.HemisphereLight(0xffffff, colors.base, 0.7));

    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(2.5, 5, 3.5);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.radius = 4;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 15;
    this.scene.add(key);

    // Rim lights in the colors of the rings, so the edges of the item pick up the platform glow.
    const [outer, , , inner] = colors.rings;
    const left = new THREE.PointLight(outer, 3, 8);
    left.position.set(-2.4, 1.8, -0.4);
    const right = new THREE.PointLight(inner ?? outer, 3, 8);
    right.position.set(2.4, 1.4, -0.8);
    const under = new THREE.PointLight(colors.glow, 0.8, 3);
    under.position.set(0, PLATFORM_TOP + 0.15, 1.6);
    this.scene.add(left, right, under);
  }

  /** Turning with the mouse, without panning and within limits so the item never leaves view. */
  private addControls(): void {
    if (this.controls) return;
    const controls = new OrbitControls(this.camera, this.renderer.domElement);
    controls.target.copy(CAMERA_TARGET);
    controls.enablePan = false;
    controls.enableDamping = this.motion;
    controls.minDistance = 3.6;
    controls.maxDistance = 7;
    controls.minPolarAngle = Math.PI / 4;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.addEventListener('change', this.draw);
    controls.update();
    this.controls = controls;
  }

  private place(object: THREE.Object3D): void {
    this.model = object;
    fitModel(object);
    object.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.pivot.add(object);
    this.addControls();
    this.play();
    this.draw();
  }

  private clearModel(): void {
    if (!this.model) return;
    this.pivot.remove(this.model);
    disposeObject(this.model);
    this.model = null;
    this.controls?.removeEventListener('change', this.draw);
    this.controls?.dispose();
    this.controls = null;
    this.camera.position.copy(CAMERA_POSITION);
    this.camera.lookAt(CAMERA_TARGET);
    this.pause();
    this.draw();
  }

  private play(): void {
    if (this.frame !== 0 || !this.onScreen || !this.model || !this.motion) return;
    this.frame = requestAnimationFrame(this.tick);
  }

  private pause(): void {
    if (this.frame !== 0) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private readonly tick = (time: number): void => {
    this.pivot.position.y = FLOAT_AMPLITUDE * Math.sin((time / 1000) * FLOAT_SPEED);
    this.controls?.update();
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };

  /** One frame on demand: after a resize, a turn of the controls or with the loop paused. */
  private readonly draw = (): void => {
    if (this.frame === 0) this.renderer.render(this.scene, this.camera);
  };
}

/**
 * Platform the item stands on: a dark disc with a lit top and glowing rings, built from
 * Three.js geometries.
 * @param colors theme colors of the rings, the disc and the glow
 * @returns the platform, centered at the origin
 */
function buildPlatform(colors: StageColors): THREE.Group {
  const platform = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.65, PLATFORM_TOP, 64),
    new THREE.MeshStandardMaterial({ color: colors.base, metalness: 0.4, roughness: 0.55 }),
  );
  base.position.y = PLATFORM_TOP / 2;
  base.receiveShadow = true;
  platform.add(base);

  const top = new THREE.Mesh(
    new THREE.CircleGeometry(1.42, 64),
    new THREE.MeshStandardMaterial({
      color: colors.base,
      emissive: colors.glow,
      emissiveIntensity: 0.35,
      metalness: 0.2,
      roughness: 0.7,
    }),
  );
  top.rotation.x = -Math.PI / 2;
  top.position.y = PLATFORM_TOP + 0.002;
  top.receiveShadow = true;
  platform.add(top);

  const radii = [1.58, 1.3, 1.02, 0.74];
  colors.rings.forEach((color, index) => {
    const radius = radii[index] ?? radii[radii.length - 1];
    const y = index === 0 ? PLATFORM_TOP * 0.55 : PLATFORM_TOP + 0.01;
    platform.add(ring(radius, 0.018, color, 1, y));
    // A wider, faint ring over it reads as the glow of the line.
    platform.add(ring(radius, 0.06, color, 0.28, y));
  });

  return platform;
}

function ring(
  radius: number,
  tube: number,
  color: THREE.Color,
  opacity: number,
  y: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 12, 128),
    new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: opacity >= 1,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

/**
 * Scales a model to the stage height, centers it and stands it on the platform, whatever size
 * and origin it was authored with.
 */
function fitModel(model: THREE.Object3D): void {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const tallest = Math.max(size.x, size.y, size.z);
  if (tallest === 0) return;
  model.scale.multiplyScalar(MODEL_HEIGHT / tallest);
  box.setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y += PLATFORM_TOP + FLOAT_GAP - box.min.y;
}

/** Frees the geometries, materials and textures of every mesh under `root`. */
function disposeObject(root: THREE.Object3D): void {
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  });
}
