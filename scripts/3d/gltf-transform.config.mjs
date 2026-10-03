import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// Resolve the transform from the pinned CLI installation invoking this config. This keeps the
// project dependency manifests untouched while ensuring that CLI and transform versions match.
const cliRequire = createRequire(process.argv[1]);
const functionsUrl = pathToFileURL(cliRequire.resolve('@gltf-transform/functions')).href;
const { quantize } = await import(functionsUrl);

export default {
  async onProgramReady({ program, io, Session }) {
    const quantizeOnly = quantize({
      pattern: /^(POSITION|NORMAL|TEXCOORD_.*|COLOR_.*)$/iu,
      patternTargets: /^(POSITION|NORMAL|TEXCOORD_.*|COLOR_.*)$/iu,
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
      quantizeColor: 8,
      quantizationVolume: 'mesh',
      normalizeWeights: false,
      cleanup: false,
    });

    program
      .command(
        'quantize-conservative',
        'Apply the T-08.2 quantization profile without broad cleanup',
      )
      .argument('<input>', 'Input GLB')
      .argument('<output>', 'Output GLB')
      .action(({ args, logger }) =>
        Session.create(io, logger, args.input, args.output).transform(async document => {
          const root = document.getRoot();
          const originalAccessors = root.listAccessors();
          await quantizeOnly(document);

          // Quantize clones changed accessors. Remove only original accessors that it replaced
          // and left unreferenced; preserve every material, skin, and other graph property.
          for (const accessor of originalAccessors) {
            const nonRootParents = accessor.listParents().filter(parent => parent !== root);
            if (nonRootParents.length === 0) accessor.dispose();
          }
        }),
      );
  },
};
