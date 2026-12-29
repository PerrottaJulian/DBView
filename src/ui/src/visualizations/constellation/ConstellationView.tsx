import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
} from '@xyflow/react';
import { getThemeDefinition } from '../../themes/registry';
import { CanvasBackground } from '../shared/CanvasBackground';
import { CanvasControls } from '../shared/CanvasControls';
import { shouldIgnoreCanvasShortcut } from '../shared/keyboardGuards';
import type { VisualizationModeProps } from '../types';
import { ConstellationEdge } from './ConstellationEdge';
import type {
  ConstellationFlowEdge,
  ConstellationFlowNode,
} from './constellationFlowTypes';
import {
  buildConstellationLayout,
  type ConstellationClusterHalo,
} from './constellationLayout';
import { ConstellationNode } from './ConstellationNode';
import { ConstellationPreviewCard } from './ConstellationPreviewCard';
import styles from './ConstellationView.module.css';

const NODE_TYPES = {
  constellationNode: ConstellationNode,
};

const EDGE_TYPES = {
  constellationEdge: ConstellationEdge,
};

const FIT_VIEW_OPTIONS = { padding: '12%' as const };
const ZOOMED_OUT_THRESHOLD = 0.55;

function formatTelemetry(tableCount: number, viewCount: number, relationCount: number): string {
  const formatter = new Intl.NumberFormat('es-AR');
  const tablesLabel = tableCount === 1 ? 'tabla' : 'tablas';
  const viewsLabel = viewCount === 1 ? 'vista' : 'vistas';
  return `${formatter.format(tableCount)} ${tablesLabel} · ${formatter.format(viewCount)} ${viewsLabel} · ${formatter.format(relationCount)} rel.`;
}

function renderClusterLabelText(cluster: ConstellationClusterHalo) {
  if (cluster.kind === 'core' && cluster.label.startsWith('Núcleo: ')) {
    const tableName = cluster.label.slice('Núcleo: '.length);
    return (
      <>
        <span>Núcleo:</span>
        <span translate="no">{tableName}</span>
      </>
    );
  }

  if (cluster.kind === 'schema') {
    return <span translate="no">{cluster.label}</span>;
  }

  return <span>{cluster.label}</span>;
}

function ConstellationInner({
  schema,
  detailLevel,
  selectedObjectId,
  onSelectObject,
  theme,
  onLayoutStateChange,
}: VisualizationModeProps) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  const { zoom } = useViewport();

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [prevDetailLevel, setPrevDetailLevel] = useState(detailLevel);
  const [showMiniMap, setShowMiniMap] = useState<boolean>(schema.objects.length >= 40);

  if (prevDetailLevel !== detailLevel) {
    setPrevDetailLevel(detailLevel);
    if (hoveredNodeId !== null) {
      setHoveredNodeId(null);
    }
    if (hoveredEdgeId !== null) {
      setHoveredEdgeId(null);
    }
  }

  const layout = useMemo(() => buildConstellationLayout(schema), [schema]);

  const initialNodes = useMemo<ConstellationFlowNode[]>(
    () =>
      layout.nodes.map((model) => ({
        id: model.id,
        type: 'constellationNode',
        position: { x: model.x, y: model.y },
        width: model.diameter,
        height: model.diameter,
        selected: selectedObjectId === model.id,
        data: {
          model,
          detailLevel,
          showSchemaPrefix: layout.showSchemaPrefix,
          isSelected: selectedObjectId === model.id,
          isHovered: false,
          isNeighbor: false,
          isDimmed: false,
        },
      })),
    // Initial snapshot for ReactFlow state; dynamic updates happen in sync effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout],
  );

  const initialEdges = useMemo<ConstellationFlowEdge[]>(
    () =>
      layout.edges.map((edgeModel) => ({
        id: edgeModel.id,
        type: 'constellationEdge',
        source: edgeModel.source,
        target: edgeModel.target,
        zIndex: 0,
        data: {
          edgeModel,
          sourceRadius: layout.nodeById.get(edgeModel.source)?.radius ?? 24,
          targetRadius: layout.nodeById.get(edgeModel.target)?.radius ?? 24,
          isActive: false,
          isDirectHover: false,
          isDimmed: false,
        },
      })),
    [layout],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<ConstellationFlowNode>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<ConstellationFlowEdge>(initialEdges);

  // Clear any pending layout busy banner (constellation layout is synchronous) and fit view on mount.
  useEffect(() => {
    onLayoutStateChange?.({ busy: false });
    const frameId = requestAnimationFrame(() => {
      void fitView(FIT_VIEW_OPTIONS);
    });
    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [layout, fitView, onLayoutStateChange]);

  const edgeById = useMemo(() => {
    const map = new Map(layout.edges.map((edge) => [edge.id, edge]));
    return map;
  }, [layout.edges]);

  // Compute active neighborhood & highlight states cleanly.
  const highlightState = useMemo(() => {
    const activeNodeIds = new Set<string>();
    const neighborNodeIds = new Set<string>();
    const activeEdgeIds = new Set<string>();

    const hoveredEdge = hoveredEdgeId ? edgeById.get(hoveredEdgeId) : undefined;
    if (hoveredEdge) {
      activeEdgeIds.add(hoveredEdge.id);
      activeNodeIds.add(hoveredEdge.source);
      activeNodeIds.add(hoveredEdge.target);
      neighborNodeIds.add(hoveredEdge.source);
      neighborNodeIds.add(hoveredEdge.target);
      return { hasFilter: true, activeNodeIds, neighborNodeIds, activeEdgeIds };
    }

    const focusObjectId = hoveredNodeId ?? selectedObjectId;
    if (focusObjectId && layout.nodeById.has(focusObjectId)) {
      activeNodeIds.add(focusObjectId);
      const neighbors = layout.adjacencyMap.get(focusObjectId);
      if (neighbors) {
        for (const neighborId of neighbors) {
          activeNodeIds.add(neighborId);
          neighborNodeIds.add(neighborId);
        }
      }
      const connectedEdges = layout.connectedEdgeIdsByObject.get(focusObjectId);
      if (connectedEdges) {
        for (const edgeId of connectedEdges) {
          activeEdgeIds.add(edgeId);
        }
      }
      return { hasFilter: true, activeNodeIds, neighborNodeIds, activeEdgeIds };
    }

    return { hasFilter: false, activeNodeIds, neighborNodeIds, activeEdgeIds };
  }, [edgeById, hoveredEdgeId, hoveredNodeId, layout, selectedObjectId]);

  // Synchronize node/edge visual states while preserving user-dragged node positions.
  useEffect(() => {
    setNodes((prevNodes) => {
      const existingPositions = new Map(prevNodes.map((n) => [n.id, n.position]));
      return layout.nodes.map((model) => {
        const currentPos = existingPositions.get(model.id) ?? { x: model.x, y: model.y };
        const isSelected = selectedObjectId === model.id;
        const isHovered = hoveredNodeId === model.id;
        const isNeighbor = highlightState.neighborNodeIds.has(model.id);
        const isDimmed = highlightState.hasFilter && !highlightState.activeNodeIds.has(model.id);

        return {
          id: model.id,
          type: 'constellationNode',
          position: currentPos,
          width: model.diameter,
          height: model.diameter,
          selected: isSelected,
          data: {
            model,
            detailLevel,
            showSchemaPrefix: layout.showSchemaPrefix,
            isSelected,
            isHovered,
            isNeighbor,
            isDimmed,
          },
        };
      });
    });

    setEdges(
      layout.edges.map((edgeModel) => {
        const isDirectHover = hoveredEdgeId === edgeModel.id;
        const isActive = highlightState.activeEdgeIds.has(edgeModel.id);
        const isDimmed = highlightState.hasFilter && !isActive;

        return {
          id: edgeModel.id,
          type: 'constellationEdge',
          source: edgeModel.source,
          target: edgeModel.target,
          zIndex: 0,
          data: {
            edgeModel,
            sourceRadius: layout.nodeById.get(edgeModel.source)?.radius ?? 24,
            targetRadius: layout.nodeById.get(edgeModel.target)?.radius ?? 24,
            isActive,
            isDirectHover,
            isDimmed,
          },
        };
      }),
    );
  }, [
    detailLevel,
    highlightState,
    hoveredEdgeId,
    hoveredNodeId,
    layout,
    selectedObjectId,
    setEdges,
    setNodes,
  ]);

  // Keyboard shortcuts for canvas zoom, fit and clear selection.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreCanvasShortcut(event)) {
        return;
      }

      if (event.key === 'Escape') {
        onSelectObject(null);
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        void zoomIn({ duration: 150 });
      } else if (event.key === '-') {
        event.preventDefault();
        void zoomOut({ duration: 150 });
      } else if (event.key === '0') {
        event.preventDefault();
        void zoomTo(1, { duration: 150 });
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        void fitView(FIT_VIEW_OPTIONS);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fitView, onSelectObject, zoomIn, zoomOut, zoomTo]);

  const clearHoverState = useCallback(() => {
    setHoveredNodeId(null);
    setHoveredEdgeId(null);
  }, []);

  const previewNode = useMemo(() => {
    if (detailLevel !== 'all') {
      return null;
    }
    const targetId = hoveredNodeId ?? selectedObjectId;
    return targetId ? layout.nodeById.get(targetId) ?? null : null;
  }, [detailLevel, hoveredNodeId, layout.nodeById, selectedObjectId]);

  const previewNeighborNames = useMemo(() => {
    if (!previewNode) {
      return [];
    }
    const neighborIds = layout.adjacencyMap.get(previewNode.id);
    if (!neighborIds || neighborIds.size === 0) {
      return [];
    }
    return Array.from(neighborIds)
      .map((id) => layout.nodeById.get(id))
      .filter((item): item is NonNullable<typeof item> => item !== undefined)
      .sort((a, b) => {
        if (b.degree !== a.degree) {
          return b.degree - a.degree;
        }
        return a.schemaObject.name.localeCompare(b.schemaObject.name);
      })
      .map((item) =>
        layout.showSchemaPrefix
          ? `${item.schemaObject.schema}.${item.schemaObject.name}`
          : item.schemaObject.name,
      );
  }, [layout, previewNode]);

  const zoomPercent = Math.round(zoom * 100);
  const isZoomedOut = zoom < ZOOMED_OUT_THRESHOLD;
  const safeZoom = Math.max(zoom, 0.25);
  const haloLabelScale = Math.min(2.2, Math.max(1, 0.85 / safeZoom));
  const nodeLabelScale = Math.min(2.0, Math.max(1, 0.78 / safeZoom));
  const canvasStyle = {
    '--constellation-halo-label-scale': haloLabelScale.toFixed(3),
    '--constellation-node-label-scale': nodeLabelScale.toFixed(3),
  } as CSSProperties;

  return (
    <div
      className={styles.canvasRoot}
      style={canvasStyle}
      data-testid="constellation-canvas"
      data-zoomed-out={isZoomedOut ? 'true' : 'false'}
      onMouseLeave={clearHoverState}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={(_event, node) => {
          clearHoverState();
          onSelectObject(node.id);
        }}
        onNodeDragStart={clearHoverState}
        onNodeMouseEnter={(_event, node) => {
          setHoveredEdgeId(null);
          setHoveredNodeId(node.id);
        }}
        onNodeMouseLeave={(_event, node) => {
          setHoveredNodeId((prev) => (prev === node.id ? null : prev));
        }}
        onPaneClick={() => {
          clearHoverState();
          onSelectObject(null);
        }}
        onMoveStart={clearHoverState}
        onEdgeMouseEnter={(_event, edge) => {
          setHoveredNodeId(null);
          setHoveredEdgeId(edge.id);
        }}
        onEdgeMouseLeave={(_event, edge) => {
          setHoveredEdgeId((prev) => (prev === edge.id ? null : prev));
        }}
        forceColorMode={getThemeDefinition(theme).colorScheme}
        minZoom={0.1}
        maxZoom={2}
        fitViewOptions={FIT_VIEW_OPTIONS}
        onlyRenderVisibleElements={schema.objects.length >= 60}
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
      >
        <CanvasBackground theme={theme} />

        {layout.clusters.length > 0 && (
          <ViewportPortal>
            <div className={styles.halosLayer} aria-hidden="true">
              {layout.clusters.map((cluster) => {
                const isClusterHighlighted =
                  !highlightState.hasFilter ||
                  cluster.objectIds.some((id) => highlightState.activeNodeIds.has(id));
                const diameter = cluster.radius * 2;
                return (
                  <div
                    key={cluster.id}
                    className={`${styles.halo} ${!isClusterHighlighted ? styles.haloDimmed : ''}`}
                    style={{
                      left: cluster.cx - cluster.radius,
                      top: cluster.cy - cluster.radius,
                      width: diameter,
                      height: diameter,
                    }}
                    data-testid="constellation-halo"
                    data-cluster-id={cluster.id}
                    data-cluster-kind={cluster.kind}
                  >
                    <div className={styles.haloLabel}>
                      {renderClusterLabelText(cluster)}
                      <span className={styles.haloCount}>· {cluster.objectIds.length}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </ViewportPortal>
        )}

        {showMiniMap && (
          <MiniMap
            className={styles.miniMap}
            pannable
            zoomable
            position="top-right"
          />
        )}
      </ReactFlow>

      {schema.objects.length > 0 && (
        <div className={styles.guideChip} aria-hidden="true">
          Tamaño: conexiones · Punteado: vista
        </div>
      )}

      {previewNode && (
        <ConstellationPreviewCard
          node={previewNode}
          showSchemaPrefix={layout.showSchemaPrefix}
          neighborNames={previewNeighborNames}
        />
      )}

      {schema.objects.length === 0 && (
        <div className={styles.emptySchemaNotice}>
          <p className={styles.emptySchemaTitle}>Esta base SQLite no contiene tablas ni vistas</p>
          <p className={styles.emptySchemaHint}>
            Probá abrir otro archivo o arrastrar una base con estructura definida.
          </p>
        </div>
      )}

      <CanvasControls
        zoomPercent={zoomPercent}
        onZoomIn={() => void zoomIn({ duration: 150 })}
        onZoomOut={() => void zoomOut({ duration: 150 })}
        onResetZoom={() => void zoomTo(1, { duration: 150 })}
        onFitView={() => void fitView(FIT_VIEW_OPTIONS)}
        showMiniMap={showMiniMap}
        onToggleMiniMap={() => setShowMiniMap((prev) => !prev)}
        telemetryText={formatTelemetry(
          layout.tableCount,
          layout.viewCount,
          layout.relationCount,
        )}
        toolbarAriaLabel="Controles de constelación"
        zoomReadoutTestId="constellation-zoom-readout"
        telemetryTestId="constellation-telemetry"
      />
    </div>
  );
}

export function ConstellationView(props: VisualizationModeProps) {
  const schemaKey = `${props.schema.sourceLabel}|${props.schema.loadedAtUtc}`;
  return (
    <ReactFlowProvider key={schemaKey}>
      <ConstellationInner {...props} />
    </ReactFlowProvider>
  );
}
