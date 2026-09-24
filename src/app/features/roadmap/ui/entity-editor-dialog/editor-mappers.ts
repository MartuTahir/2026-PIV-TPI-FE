import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import type { Biome as RoadmapBiome } from '../../data-access/roadmap/biomes';
import type { Activity, NewActivity } from '../../data-access/roadmap/roadmap.models';
import type { EditorResult } from './entity-editor-dialog.component';

// Shared by the teacher map and the list editor, so both save nodes and sections the same way.

/** Roadmap biomes (3D asset folders) predate the editor palette — map for the dialog only. */
export function toEditorBiome(biome: RoadmapBiome | undefined): EditorBiome {
  if (biome === 'Desert') return 'desert';
  if (biome === 'Snow') return 'snow';
  return 'meadow';
}

/** Dialog palette back to roadmap biomes. */
export function toRoadmapBiome(biome: EditorBiome): RoadmapBiome {
  if (biome === 'desert') return 'Desert';
  if (biome === 'snow') return 'Snow';
  if (biome === 'lava') return 'Nether';
  return 'Forest';
}

/** New node from the dialog: mandatory and one retry by default (tech-debt D10). */
export function newNodeFromEditor(r: EditorResult): NewActivity {
  const nodeType = r.nodeType ?? 'theory';
  return {
    name: r.title.trim(),
    type: nodeType,
    isMandatory: true,
    allowedRetries: 1,
    description: r.description,
    resourceUrl: nodeType === 'theory' ? r.url : undefined,
  };
}

/** Edited node: the dialog only changes name, type, description and link; the rest is kept. */
export function editedNodeFromEditor(r: EditorResult, current: Activity): NewActivity {
  const nodeType = r.nodeType ?? current.type;
  return {
    name: r.title.trim() || current.name,
    type: nodeType,
    isMandatory: current.isMandatory,
    allowedRetries: current.allowedRetries,
    description: r.description,
    difficulty: current.difficulty,
    resourceUrl: nodeType === 'theory' ? r.url : undefined,
    resourceType: current.resourceType,
  };
}
