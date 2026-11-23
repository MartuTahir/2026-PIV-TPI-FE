import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const evidenceDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(evidenceDirectory, '..', '..', '..', '..');

const samples = [
  {
    name: 'Skeleton_Warrior',
    original: 'src/assets/roadmap/world-3d/Assets/CharacterV2/Characters/gltf/Skeleton_Warrior.glb',
    validation: {
      original: { errors: 0, warnings: 9, infos: 1, hints: 58 },
      optimized: { errors: 0, warnings: 9, infos: 1, hints: 0 },
    },
  },
  {
    name: 'cactus_3',
    original: 'src/assets/roadmap/world/Hexagon/Assets/gltf/decoration/nature/cactus_3.glb',
    validation: {
      original: { errors: 0, warnings: 0, infos: 0, hints: 0 },
      optimized: { errors: 0, warnings: 0, infos: 0, hints: 0 },
    },
  },
  {
    name: 'Spaceprobe-dec',
    original: 'src/assets/roadmap/world-3d/Assets/Space/Decoration/Spaceprobe-dec.glb',
    validation: {
      original: { errors: 0, warnings: 0, infos: 0, hints: 0 },
      optimized: { errors: 0, warnings: 0, infos: 0, hints: 0 },
    },
  },
  {
    name: 'avatar-low-poly-approved',
    original: 'src/assets/roadmap/world-3d/Assets/Avatar/avatar-low-poly-approved.glb',
    validation: {
      original: { errors: 0, warnings: 203, infos: 0, hints: 0 },
      optimized: { errors: 0, warnings: 203, infos: 67, hints: 0 },
    },
  },
];

const componentReaders = {
  5120: { bytes: 1, read: (buffer, offset) => buffer.readInt8(offset) },
  5121: { bytes: 1, read: (buffer, offset) => buffer.readUInt8(offset) },
  5122: { bytes: 2, read: (buffer, offset) => buffer.readInt16LE(offset) },
  5123: { bytes: 2, read: (buffer, offset) => buffer.readUInt16LE(offset) },
  5125: { bytes: 4, read: (buffer, offset) => buffer.readUInt32LE(offset) },
  5126: { bytes: 4, read: (buffer, offset) => buffer.readFloatLE(offset) },
};

const typeComponents = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function parseGlb(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67 || buffer.readUInt32LE(4) !== 2) {
    throw new Error('Expected a glTF 2.0 GLB.');
  }

  let json;
  let binary;
  let offset = 12;

  while (offset < buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const chunk = buffer.subarray(offset + 8, offset + 8 + length);

    if (type === 0x4e4f534a) {
      json = JSON.parse(chunk.toString('utf8').replace(/[\u0000 ]+$/u, ''));
    } else if (type === 0x004e4942) {
      binary = chunk;
    }

    offset += 8 + length;
  }

  if (!json || !binary) throw new Error('GLB is missing its JSON or BIN chunk.');
  return { json, binary };
}

function readAccessor(document, accessorIndex) {
  const accessor = document.json.accessors[accessorIndex];
  if (accessor.sparse) throw new Error(`Sparse accessor ${accessorIndex} is not supported.`);

  const view = document.json.bufferViews[accessor.bufferView];
  const reader = componentReaders[accessor.componentType];
  const componentCount = typeComponents[accessor.type];
  const elementBytes = reader.bytes * componentCount;
  const stride = view.byteStride ?? elementBytes;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = [];

  for (let element = 0; element < accessor.count; element += 1) {
    const elementOffset = start + element * stride;
    for (let component = 0; component < componentCount; component += 1) {
      values.push(reader.read(document.binary, elementOffset + component * reader.bytes));
    }
  }

  return values;
}

function hashNumbers(values) {
  const hash = createHash('sha256');
  const bytes = Buffer.allocUnsafe(8);
  for (const value of values) {
    // Treat -0 and +0 as the same numeric value. Repacking may canonicalize
    // signed zero without changing skinning behavior.
    bytes.writeDoubleLE(Object.is(value, -0) ? 0 : value);
    hash.update(bytes);
  }
  return hash.digest('hex');
}

function accessorRecord(document, accessorIndex) {
  const accessor = document.json.accessors[accessorIndex];
  const values = readAccessor(document, accessorIndex);
  return {
    componentType: accessor.componentType,
    type: accessor.type,
    count: accessor.count,
    normalized: accessor.normalized ?? false,
    valuesSha256: hashNumbers(values),
  };
}

function attributeAccessors(document, semanticPrefix) {
  const indices = [];
  for (const mesh of document.json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      for (const [semantic, accessorIndex] of Object.entries(primitive.attributes)) {
        if (semantic.startsWith(semanticPrefix)) indices.push(accessorIndex);
      }
    }
  }
  return indices;
}

function compareAttributeValues(original, optimized, semanticPrefix) {
  const originalIndices = attributeAccessors(original, semanticPrefix);
  const optimizedIndices = attributeAccessors(optimized, semanticPrefix);
  let maxAbsoluteDifference = 0;
  let differingValues = 0;
  let comparedValues = 0;

  for (let accessor = 0; accessor < originalIndices.length; accessor += 1) {
    const left = readAccessor(original, originalIndices[accessor]);
    const right = readAccessor(optimized, optimizedIndices[accessor]);
    for (let value = 0; value < left.length; value += 1) {
      const difference = Math.abs(left[value] - right[value]);
      maxAbsoluteDifference = Math.max(maxAbsoluteDifference, difference);
      if (difference !== 0) differingValues += 1;
      comparedValues += 1;
    }
  }

  return {
    accessorCountEqual: originalIndices.length === optimizedIndices.length,
    comparedValues,
    differingValues,
    maxAbsoluteDifference,
  };
}

function animationSummary(document) {
  return (document.json.animations ?? []).map(animation => {
    const inputAccessors = animation.samplers.map(sampler => sampler.input);
    const outputAccessors = animation.samplers.map(sampler => sampler.output);
    const times = inputAccessors.flatMap(accessorIndex => readAccessor(document, accessorIndex));

    return {
      name: animation.name ?? null,
      channels: animation.channels.length,
      samplers: animation.samplers.length,
      interpolation: [
        ...new Set(animation.samplers.map(sampler => sampler.interpolation ?? 'LINEAR')),
      ].sort(),
      durationSeconds: times.length === 0 ? 0 : Math.max(...times),
      inputAccessors: inputAccessors.map(index => accessorRecord(document, index)),
      outputAccessors: outputAccessors.map(index => accessorRecord(document, index)),
    };
  });
}

function materialSummary(json) {
  return (json.materials ?? []).map(material => ({
    name: material.name ?? null,
    alphaMode: material.alphaMode ?? 'OPAQUE',
    alphaCutoff: material.alphaCutoff ?? 0.5,
    doubleSided: material.doubleSided ?? false,
    emissiveFactor: material.emissiveFactor ?? [0, 0, 0],
    pbrMetallicRoughness: {
      baseColorFactor: material.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1],
      baseColorTexture: material.pbrMetallicRoughness?.baseColorTexture ? true : false,
      metallicFactor: material.pbrMetallicRoughness?.metallicFactor ?? 1,
      metallicRoughnessTexture: material.pbrMetallicRoughness?.metallicRoughnessTexture
        ? true
        : false,
      roughnessFactor: material.pbrMetallicRoughness?.roughnessFactor ?? 1,
    },
    normalTexture: material.normalTexture ? true : false,
    occlusionTexture: material.occlusionTexture ? true : false,
    emissiveTexture: material.emissiveTexture ? true : false,
  }));
}

function imageSummary(document) {
  return (document.json.images ?? []).map(image => {
    if (image.bufferView === undefined) {
      return { name: image.name ?? null, mimeType: image.mimeType ?? null, uri: image.uri };
    }
    const view = document.json.bufferViews[image.bufferView];
    const bytes = document.binary.subarray(
      view.byteOffset ?? 0,
      (view.byteOffset ?? 0) + view.byteLength,
    );
    return {
      name: image.name ?? null,
      mimeType: image.mimeType ?? null,
      bytes: bytes.length,
      sha256: sha256(bytes),
    };
  });
}

function summarize(document, fileBuffer) {
  const { json } = document;
  let vertices = 0;
  let triangles = 0;
  let primitives = 0;
  const weights = [];
  const attributes = {};

  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      primitives += 1;
      vertices += json.accessors[primitive.attributes.POSITION].count;
      const count =
        primitive.indices === undefined
          ? json.accessors[primitive.attributes.POSITION].count
          : json.accessors[primitive.indices].count;
      if ((primitive.mode ?? 4) === 4) triangles += count / 3;

      for (const [semantic, accessorIndex] of Object.entries(primitive.attributes)) {
        attributes[semantic] ??= new Set();
        attributes[semantic].add(json.accessors[accessorIndex].componentType);
        if (semantic.startsWith('WEIGHTS_')) weights.push(accessorRecord(document, accessorIndex));
      }
    }
  }

  const skins = (json.skins ?? []).map(skin => ({
    name: skin.name ?? null,
    jointCount: skin.joints.length,
    jointNames: skin.joints.map(index => json.nodes[index]?.name ?? null),
    skeletonName: skin.skeleton === undefined ? null : (json.nodes[skin.skeleton]?.name ?? null),
    inverseBindMatrices:
      skin.inverseBindMatrices === undefined
        ? null
        : accessorRecord(document, skin.inverseBindMatrices),
  }));
  const skinnedNodes = (json.nodes ?? [])
    .filter(node => node.skin !== undefined)
    .map(node => ({
      name: node.name ?? null,
      meshName: node.mesh === undefined ? null : (json.meshes[node.mesh]?.name ?? null),
      jointNames: json.skins[node.skin].joints.map(index => json.nodes[index]?.name ?? null),
    }));

  return {
    bytes: fileBuffer.length,
    mib: fileBuffer.length / 1024 / 1024,
    sha256: sha256(fileBuffer),
    extensionsUsed: [...(json.extensionsUsed ?? [])].sort(),
    extensionsRequired: [...(json.extensionsRequired ?? [])].sort(),
    nodes: json.nodes?.length ?? 0,
    namedNodes: (json.nodes ?? [])
      .map(node => node.name)
      .filter(Boolean)
      .sort(),
    meshes: json.meshes?.length ?? 0,
    meshNames: (json.meshes ?? [])
      .map(mesh => mesh.name)
      .filter(Boolean)
      .sort(),
    primitives,
    vertices,
    triangles,
    attributes: Object.fromEntries(
      Object.entries(attributes).map(([semantic, types]) => [semantic, [...types].sort()]),
    ),
    materials: materialSummary(json),
    textures: json.textures?.length ?? 0,
    images: imageSummary(document),
    skins,
    skinnedNodes,
    weights,
    animations: animationSummary(document),
  };
}

function hashJson(value) {
  return sha256(Buffer.from(JSON.stringify(value), 'utf8'));
}

function compactSummary(summary) {
  const animationNames = summary.animations.map(({ name }) => name);
  const animationDurations = summary.animations.map(({ durationSeconds }) => durationSeconds);
  const jointSets = summary.skins.map(({ jointNames, skeletonName }) => ({
    jointNames,
    skeletonName,
  }));

  return {
    bytes: summary.bytes,
    mib: summary.mib,
    sha256: summary.sha256,
    vertices: summary.vertices,
    triangles: summary.triangles,
    primitives: summary.primitives,
    meshes: summary.meshes,
    nodes: summary.nodes,
    materials: summary.materials.length,
    textures: summary.textures,
    embeddedImages: {
      count: summary.images.length,
      totalBytes: summary.images.reduce((total, image) => total + (image.bytes ?? 0), 0),
      metadataSha256: hashJson(summary.images),
    },
    animations: {
      count: summary.animations.length,
      channels: summary.animations.reduce((total, animation) => total + animation.channels, 0),
      samplers: summary.animations.reduce((total, animation) => total + animation.samplers, 0),
      namesSha256: hashJson(animationNames),
      durationsSha256: hashJson(animationDurations),
    },
    skinning: {
      skins: summary.skins.length,
      skinnedNodes: summary.skinnedNodes.length,
      jointCounts: [...new Set(summary.skins.map(({ jointCount }) => jointCount))].sort(
        (left, right) => left - right,
      ),
      jointSetsSha256: hashJson(jointSets),
    },
    weights: {
      accessors: summary.weights.length,
      values: summary.weights.reduce(
        (total, accessor) => total + accessor.count * typeComponents[accessor.type],
        0,
      ),
    },
    attributes: summary.attributes,
    extensionsUsed: summary.extensionsUsed,
    extensionsRequired: summary.extensionsRequired,
  };
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function compare(original, optimized) {
  return {
    reductionBytes: original.bytes - optimized.bytes,
    reductionPercent: ((original.bytes - optimized.bytes) / original.bytes) * 100,
    trianglesEqual: original.triangles === optimized.triangles,
    primitiveCountEqual: original.primitives === optimized.primitives,
    namedNodesPreserved: original.namedNodes.every(name => optimized.namedNodes.includes(name)),
    meshNamesPreserved: original.meshNames.every(name => optimized.meshNames.includes(name)),
    materialsFunctionallyEqual: same(original.materials, optimized.materials),
    embeddedImagesByteEqual: same(original.images, optimized.images),
    skinCountEqual: original.skins.length === optimized.skins.length,
    skinnedNodeBindingsEqual: same(original.skinnedNodes, optimized.skinnedNodes),
    optimizedSkinsUseOriginalJointSets: optimized.skins.every(optimizedSkin =>
      original.skins.some(
        originalSkin =>
          same(originalSkin.jointNames, optimizedSkin.jointNames) &&
          originalSkin.skeletonName === optimizedSkin.skeletonName,
      ),
    ),
    jointNamesEqual: same(
      original.skins.map(({ jointCount, jointNames, skeletonName }) => ({
        jointCount,
        jointNames,
        skeletonName,
      })),
      optimized.skins.map(({ jointCount, jointNames, skeletonName }) => ({
        jointCount,
        jointNames,
        skeletonName,
      })),
    ),
    weightsByteValuesEqual: same(original.weights, optimized.weights),
    animationNamesEqual: same(
      original.animations.map(({ name }) => name),
      optimized.animations.map(({ name }) => name),
    ),
    animationDurationsEqual: same(
      original.animations.map(({ durationSeconds }) => durationSeconds),
      optimized.animations.map(({ durationSeconds }) => durationSeconds),
    ),
    animationChannelsEqual: same(
      original.animations.map(({ channels, samplers, interpolation }) => ({
        channels,
        samplers,
        interpolation,
      })),
      optimized.animations.map(({ channels, samplers, interpolation }) => ({
        channels,
        samplers,
        interpolation,
      })),
    ),
    animationAccessorValuesEqual: same(
      original.animations.map(({ inputAccessors, outputAccessors }) => ({
        inputAccessors,
        outputAccessors,
      })),
      optimized.animations.map(({ inputAccessors, outputAccessors }) => ({
        inputAccessors,
        outputAccessors,
      })),
    ),
  };
}

const result = {
  generatedAt: new Date().toISOString(),
  technique: {
    tool: '@gltf-transform/cli',
    version: '4.5.1',
    command: 'quantize',
    pattern: '{POSITION,NORMAL,TEXCOORD_*,COLOR_*}',
    quantizePosition: 14,
    quantizeNormal: 10,
    quantizeTexcoord: 12,
    quantizeColor: 8,
    quantizeWeights: false,
    quantizationVolume: 'mesh',
  },
  samples: [],
};

for (const sample of samples) {
  const originalPath = path.join(repositoryRoot, sample.original);
  const optimizedPath = path.join(evidenceDirectory, 'optimized', `${sample.name}.quantized.glb`);
  const [originalBuffer, optimizedBuffer] = await Promise.all([
    readFile(originalPath),
    readFile(optimizedPath),
  ]);
  const originalDocument = parseGlb(originalBuffer);
  const optimizedDocument = parseGlb(optimizedBuffer);
  const original = summarize(originalDocument, originalBuffer);
  const optimized = summarize(optimizedDocument, optimizedBuffer);
  const comparison = compare(original, optimized);
  result.samples.push({
    name: sample.name,
    originalPath: sample.original.replaceAll('\\', '/'),
    optimizedPath: path.relative(repositoryRoot, optimizedPath).replaceAll('\\', '/'),
    original: compactSummary(original),
    optimized: compactSummary(optimized),
    reduction: {
      bytes: comparison.reductionBytes,
      percent: comparison.reductionPercent,
    },
    validation: sample.validation,
    comparison,
    numericChecks: {
      weights: compareAttributeValues(originalDocument, optimizedDocument, 'WEIGHTS_'),
    },
  });
}

await writeFile(
  path.join(evidenceDirectory, 'pilot-analysis.json'),
  `${JSON.stringify(result, null, 2)}\n`,
  'utf8',
);

for (const sample of result.samples) {
  console.log(
    `${sample.name}: ${sample.original.bytes} -> ${sample.optimized.bytes} bytes ` +
      `(${sample.comparison.reductionPercent.toFixed(2)}%)`,
  );
  console.log(sample.comparison);
}
