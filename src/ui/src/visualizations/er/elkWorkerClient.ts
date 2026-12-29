import ELK, { type ElkNode } from 'elkjs/lib/elk-api';

export interface LayoutNodeInput {
  id: string;
  width: number;
  height: number;
}

export interface LayoutEdgeInput {
  id: string;
  source: string;
  target: string;
}

export interface LayoutResult {
  positions: Map<string, { x: number; y: number }>;
  durationMs: number;
  usedWorker: boolean;
}

const ELK_LAYOUT_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.aspectRatio': '1.6',
  'elk.layered.wrapping.strategy': 'MULTI_EDGE',
  'elk.layered.wrapping.correctionFactor': '1.0',
  'elk.spacing.nodeNode': '44',
  'elk.layered.spacing.nodeNodeBetweenLayers': '72',
  'elk.layered.spacing.edgeNodeBetweenLayers': '32',
  'elk.separateConnectedComponents': 'true',
  'elk.spacing.componentComponent': '64',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
};

function createGridFallbackPositions(nodes: LayoutNodeInput[]): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length)));
  let cursorX = 0;
  let cursorY = 0;
  let rowMaxHeight = 0;

  nodes.forEach((node, index) => {
    const col = index % columns;
    if (col === 0 && index > 0) {
      cursorX = 0;
      cursorY += rowMaxHeight + 56;
      rowMaxHeight = 0;
    }

    positions.set(node.id, { x: cursorX, y: cursorY });
    cursorX += node.width + 64;
    rowMaxHeight = Math.max(rowMaxHeight, node.height);
  });

  return positions;
}

export async function computeErLayout(
  nodes: LayoutNodeInput[],
  edges: LayoutEdgeInput[],
  signal?: AbortSignal,
): Promise<LayoutResult> {
  const startedAt = performance.now();

  if (nodes.length === 0) {
    return {
      positions: new Map(),
      durationMs: 0,
      usedWorker: false,
    };
  }

  if (typeof Worker === 'undefined') {
    return {
      positions: createGridFallbackPositions(nodes),
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      usedWorker: false,
    };
  }

  const elk = new ELK({
    workerFactory: () =>
      new Worker(new URL('elkjs/lib/elk-worker.min.js', import.meta.url), {
        type: 'classic',
      }),
  });

  const handleAbort = () => {
    elk.terminateWorker();
  };

  signal?.addEventListener('abort', handleAbort, { once: true });

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: ELK_LAYOUT_OPTIONS,
    children: nodes.map((node) => ({
      id: node.id,
      width: node.width,
      height: node.height,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  try {
    const layouted = await elk.layout(graph);
    if (signal?.aborted) {
      throw new DOMException('Layout cancelled', 'AbortError');
    }

    const positions = new Map<string, { x: number; y: number }>();
    for (const child of layouted.children ?? []) {
      positions.set(child.id, {
        x: Math.round(child.x ?? 0),
        y: Math.round(child.y ?? 0),
      });
    }

    return {
      positions,
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      usedWorker: true,
    };
  } finally {
    signal?.removeEventListener('abort', handleAbort);
    elk.terminateWorker();
  }
}
