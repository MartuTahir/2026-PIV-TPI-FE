import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const models = [
  {
    name: 'desert_voxel_low_poly.glb',
    original: '/src/assets/roadmap/world-3d/Assets/House/Desert/desert_voxel_low_poly.glb',
    quantized:
      '/docs/performance/evidence/t-08-3/generated/roadmap/world-3d/Assets/House/Desert/desert_voxel_low_poly.quantized.glb',
  },
  {
    name: 'earth-dec.glb',
    original: '/src/assets/roadmap/world-3d/Assets/Space/Nodes/earth-dec.glb',
    quantized:
      '/docs/performance/evidence/t-08-3/generated/roadmap/world-3d/Assets/Space/Nodes/earth-dec.quantized.glb',
  },
  {
    name: 'snowman.glb',
    original: '/src/assets/roadmap/world/Hexagon/Assets/gltf/decoration/nature/snowman.glb',
    quantized:
      '/docs/performance/evidence/t-08-3/generated/roadmap/world/Hexagon/Assets/gltf/decoration/nature/snowman.quantized.glb',
  },
];

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.setScissorTest(true);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

function rounded(values) {
  return values.map(value => Number(value.toFixed(8)));
}

function vector(vector3) {
  return rounded(vector3.toArray());
}

function boundsFor(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  return {
    min: vector(box.min),
    max: vector(box.max),
    center: vector(box.getCenter(new THREE.Vector3())),
    size: vector(box.getSize(new THREE.Vector3())),
  };
}

function recordsFor(root) {
  const records = [];
  function visit(object, path) {
    object.updateMatrix();
    records.push({
      path,
      name: object.name,
      type: object.type,
      position: vector(object.position),
      quaternion: rounded(object.quaternion.toArray()),
      scale: vector(object.scale),
      matrix: rounded(object.matrix.elements),
      matrixWorld: rounded(object.matrixWorld.elements),
    });
    object.children.forEach((child, index) => visit(child, `${path}/${index}`));
  }
  root.updateMatrixWorld(true);
  visit(root, '0');
  return records;
}

function maximumMatrixDelta(original, quantized, key) {
  const quantizedByPath = new Map(quantized.map(record => [record.path, record]));
  let maximum = 0;
  let compared = 0;
  for (const record of original) {
    const other = quantizedByPath.get(record.path);
    if (!other || record[key].length !== other[key].length) continue;
    compared += 1;
    for (let index = 0; index < record[key].length; index += 1) {
      maximum = Math.max(maximum, Math.abs(record[key][index] - other[key][index]));
    }
  }
  return { compared, maximum: Number(maximum.toFixed(8)) };
}

function makeScene(root, commonTransform) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x172033);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 3);
  key.position.set(3, 5, 4);
  scene.add(key);
  const container = new THREE.Group();
  container.add(root);
  container.scale.setScalar(commonTransform.scale);
  container.position.fromArray(commonTransform.position);
  scene.add(container);
  return scene;
}

const loader = new GLTFLoader();
const rows = [];
for (const model of models) {
  const [originalGltf, quantizedGltf] = await Promise.all([
    loader.loadAsync(`${model.original}?isolated=${window.__T084_THREE_VERSION__}`),
    loader.loadAsync(`${model.quantized}?isolated=${window.__T084_THREE_VERSION__}`),
  ]);
  const originalBounds = boundsFor(originalGltf.scene);
  const quantizedBounds = boundsFor(quantizedGltf.scene);
  const originalRecords = recordsFor(originalGltf.scene);
  const quantizedRecords = recordsFor(quantizedGltf.scene);
  const largestOriginalDimension = Math.max(...originalBounds.size);
  const scale = 1.8 / Math.max(largestOriginalDimension, 0.0001);
  const commonTransform = {
    scale,
    position: originalBounds.center.map(value => -value * scale),
  };
  rows.push({
    model,
    original: {
      gltf: originalGltf,
      scene: makeScene(originalGltf.scene, commonTransform),
      bounds: originalBounds,
      records: originalRecords,
    },
    quantized: {
      gltf: quantizedGltf,
      scene: makeScene(quantizedGltf.scene, commonTransform),
      bounds: quantizedBounds,
      records: quantizedRecords,
    },
    commonTransform,
  });
}

const columns = 2;
const cellWidth = Math.floor(innerWidth / columns);
const cellHeight = Math.floor(innerHeight / rows.length);
const camera = new THREE.PerspectiveCamera(34, cellWidth / cellHeight, 0.01, 100);
camera.position.set(2.4, 1.8, 3.4);
camera.lookAt(0, 0, 0);
camera.updateMatrixWorld(true);

for (const [rowIndex, row] of rows.entries()) {
  for (const [columnIndex, variant] of ['original', 'quantized'].entries()) {
    const label = document.createElement('div');
    label.textContent = `${row.model.name} — ${variant}`;
    Object.assign(label.style, {
      position: 'fixed',
      left: `${columnIndex * cellWidth}px`,
      top: `${rowIndex * cellHeight}px`,
      width: `${cellWidth}px`,
      padding: '8px 10px',
      boxSizing: 'border-box',
      background: 'rgba(2, 6, 23, 0.82)',
      color: '#e2e8f0',
      font: '15px monospace',
      zIndex: '2',
    });
    document.body.appendChild(label);
  }
}

renderer.setAnimationLoop(() => {
  renderer.setScissorTest(false);
  renderer.setClearColor(0x020617, 1);
  renderer.clear();
  renderer.setScissorTest(true);
  for (const [rowIndex, row] of rows.entries()) {
    for (const [columnIndex, variant] of ['original', 'quantized'].entries()) {
      const x = columnIndex * cellWidth;
      const y = innerHeight - (rowIndex + 1) * cellHeight;
      renderer.setViewport(x, y, cellWidth, cellHeight);
      renderer.setScissor(x, y, cellWidth, cellHeight);
      renderer.render(row[variant].scene, camera);
    }
  }
});

await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

window.__T084_ISOLATED_RESULT__ = {
  threeVersion: THREE.REVISION,
  requestedVersion: window.__T084_THREE_VERSION__,
  camera: {
    fov: camera.fov,
    aspect: camera.aspect,
    near: camera.near,
    far: camera.far,
    position: vector(camera.position),
    quaternion: rounded(camera.quaternion.toArray()),
  },
  lighting: {
    hemisphere: { sky: 0xffffff, ground: 0x334155, intensity: 2.2 },
    directional: { color: 0xffffff, intensity: 3, position: [3, 5, 4] },
  },
  models: rows.map(row => ({
    model: row.model.name,
    paths: row.model,
    commonTransform: row.commonTransform,
    original: {
      bounds: row.original.bounds,
      nodes: row.original.records.length,
      meshes: row.original.records.filter(record => record.type === 'Mesh').length,
      records: row.original.records,
    },
    quantized: {
      bounds: row.quantized.bounds,
      nodes: row.quantized.records.length,
      meshes: row.quantized.records.filter(record => record.type === 'Mesh').length,
      records: row.quantized.records,
    },
    comparisons: {
      localMatrix: maximumMatrixDelta(row.original.records, row.quantized.records, 'matrix'),
      worldMatrix: maximumMatrixDelta(row.original.records, row.quantized.records, 'matrixWorld'),
    },
  })),
};
