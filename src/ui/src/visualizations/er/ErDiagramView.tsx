import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
} from '@xyflow/react';
import { FitViewIcon, MapIcon, MinusIcon, PlusIcon } from '../../components/Icons';
import type { VisualizationModeProps } from '../types';
import { computeErLayout } from './elkWorkerClient';
import {
  buildErGraphModel,
  estimateNodeDimensions,
  type ErObjectFlowNode,
  type ErRelationFlowEdge,
} from './erGraphMapper';
import { ErObjectNode } from './ErObjectNode';
import { ErRelationEdge } from './ErRelationEdge';
import styles from './ErDiagramView.module.css';

const NODE_TYPES = {
  erObject: ErObjectNode,
};

const EDGE_TYPES = {
  erRelation: ErRelationEdge,
};

const FIT_VIEW_OPTIONS = { padding: '12%' as const };

function formatTelemetry(tableCount: number, viewCount: number, relationCount: number): string {
  const formatter = new Intl.NumberFormat('es-AR');
  const tablesLabel = tableCount === 1 ? 'tabla' : 'tablas';
  const viewsLabel = viewCount === 1 ? 'vista' : 'vistas';
  return `${formatter.format(tableCount)} ${tablesLabel} · ${formatter.format(viewCount)} ${viewsLabel} · ${formatter.format(relationCount)} rel.`;
}

function ErDiagramInner({
  schema,
  detailLevel,
  selectedObjectId,
  onSelectObject,
  theme,
  onLayoutStateChange,
}: VisualizationModeProps) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  const { zoom } = useViewport();

  const [expandedObjectIds, setExpandedObjectIds] = useState<Set<string>>(() => new Set());
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredFk, setHoveredFk] = useState<{ objectId: string; columnName: string } | null>(null);
  const [showMiniMap, setShowMiniMap] = useState<boolean>(schema.objects.length >= 40);
  const positionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  const handleToggleExpand = useCallback((objectId: string) => {
    setExpandedObjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(objectId)) {
        next.delete(objectId);
      } else {
        next.add(objectId);
      }
      return next;
    });
  }, []);

  const handleHoverFkColumn = useCallback((objectId: string, columnName: string | null) => {
    if (!columnName) {
      setHoveredFk((prev) => (prev?.objectId === objectId ? null : prev));
      return;
    }
    setHoveredFk({ objectId, columnName });
  }, []);

  const baseModel = useMemo(
    () =>
      buildErGraphModel(schema, detailLevel, {
        selectedObjectId,
        expandedObjectIds,
        onToggleExpand: handleToggleExpand,
        onHoverFkColumn: handleHoverFkColumn,
      }),
    [schema, detailLevel, selectedObjectId, expandedObjectIds, handleToggleExpand, handleHoverFkColumn],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<ErObjectFlowNode>(baseModel.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<ErRelationFlowEdge>(baseModel.edges);

  // Run ELK automatic layout in Web Worker whenever the schema or detail level changes.
  useEffect(() => {
    const controller = new AbortController();
    const objectIds = new Set(schema.objects.map((obj) => obj.id));

    const tableCount = schema.objects.filter((obj) => obj.kind === 'table').length;
    onLayoutStateChange?.({
      busy: true,
      message: `Calculando diagrama (${new Intl.NumberFormat('es-AR').format(tableCount)} ${tableCount === 1 ? 'tabla' : 'tablas'})…`,
    });

    const layoutNodes = schema.objects.map((obj) => {
      const dims = estimateNodeDimensions(obj, detailLevel, false);
      return { id: obj.id, width: dims.width, height: dims.height };
    });
    const layoutEdges: { id: string; source: string; target: string }[] = [];
    for (const obj of schema.objects) {
      obj.foreignKeys.forEach((fk, index) => {
        if (objectIds.has(fk.sourceObjectId) && objectIds.has(fk.targetObjectId)) {
          layoutEdges.push({
            id: `${fk.sourceObjectId}::${fk.name}::${index}`,
            source: fk.sourceObjectId,
            target: fk.targetObjectId,
          });
        }
      });
    }

    void computeErLayout(layoutNodes, layoutEdges, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        positionsRef.current = result.positions;
        setNodes((current) =>
          current.map((node) => {
            const nextPos = result.positions.get(node.id);
            return nextPos ? { ...node, position: nextPos } : node;
          }),
        );
        onLayoutStateChange?.({ busy: false });

        requestAnimationFrame(() => {
          if (!controller.signal.aborted) {
            void fitView(FIT_VIEW_OPTIONS);
          }
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        onLayoutStateChange?.({ busy: false });
      });

    return () => {
      controller.abort();
      onLayoutStateChange?.({ busy: false });
    };
  }, [schema, detailLevel, fitView, onLayoutStateChange, setNodes]);

  // Synchronize node/edge visual highlighting states without re-running ELK layout.
  useEffect(() => {
    const activeEdgeIds = new Set<string>();
    const targetColumnsByObject = new Map<string, Set<string>>();

    for (const edge of baseModel.edges) {
      const relation = edge.data?.relation;
      if (!relation) {
        continue;
      }

      const matchesEdgeHover = hoveredEdgeId === edge.id;
      const matchesFkHover =
        hoveredFk !== null &&
        relation.sourceObjectId === hoveredFk.objectId &&
        relation.sourceColumns.some(
          (col) => col.toLowerCase() === hoveredFk.columnName.toLowerCase(),
        );
      const matchesSelected =
        selectedObjectId !== null &&
        (relation.sourceObjectId === selectedObjectId ||
          relation.targetObjectId === selectedObjectId);

      if (matchesEdgeHover || matchesFkHover || (hoveredFk === null && hoveredEdgeId === null && matchesSelected)) {
        activeEdgeIds.add(edge.id);
      }

      if (matchesFkHover) {
        let cols = targetColumnsByObject.get(relation.targetObjectId);
        if (!cols) {
          cols = new Set<string>();
          targetColumnsByObject.set(relation.targetObjectId, cols);
        }
        for (const targetCol of relation.targetColumns) {
          if (targetCol) {
            cols.add(targetCol.toLowerCase());
          }
        }
      }
    }

    const hasFocusFilter =
      selectedObjectId !== null || hoveredEdgeId !== null || hoveredFk !== null;

    setNodes((prevNodes) => {
      const existingPositions = new Map(prevNodes.map((n) => [n.id, n.position]));
      return baseModel.nodes.map((node) => {
        const currentPos =
          existingPositions.get(node.id) ?? positionsRef.current.get(node.id) ?? node.position;
        const targetCols = targetColumnsByObject.get(node.id);
        return {
          ...node,
          position: currentPos,
          data: {
            ...node.data,
            highlightedColumnNames: targetCols ? Array.from(targetCols) : [],
            hoveredFkColumnName:
              hoveredFk && hoveredFk.objectId === node.id ? hoveredFk.columnName : null,
          },
        };
      });
    });

    setEdges(
      baseModel.edges.map((edge) => {
        const isActive = activeEdgeIds.has(edge.id);
        const isMuted = hasFocusFilter && !isActive;
        return {
          ...edge,
          zIndex: 0,
          data: edge.data
            ? {
                ...edge.data,
                isActive,
                isMuted,
              }
            : edge.data,
        };
      }),
    );
  }, [baseModel, hoveredEdgeId, hoveredFk, selectedObjectId, setNodes, setEdges]);

  // Keyboard shortcuts for canvas zoom, fit and clear selection.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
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

  const zoomPercent = Math.round(zoom * 100);

  const clearHoverState = useCallback(() => {
    setHoveredEdgeId(null);
    setHoveredFk(null);
  }, []);

  return (
    <div
      className={styles.canvasRoot}
      data-testid="er-canvas"
      onMouseLeave={clearHoverState}
    >
      <svg className={styles.markerDefs} aria-hidden="true">
        <defs>
          <marker id="er-one" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
            <path d="M4 2v8" fill="none" className={styles.markerStrokeDefault} strokeWidth="1.4" />
          </marker>
          <marker id="er-one-active" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
            <path d="M4 2v8" fill="none" className={styles.markerStrokeActive} strokeWidth="1.8" />
          </marker>
          <marker id="er-many" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
            <path d="M12 2L3 7l9 5" fill="none" className={styles.markerStrokeDefault} strokeWidth="1.4" />
          </marker>
          <marker id="er-many-active" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
            <path d="M12 2L3 7l9 5" fill="none" className={styles.markerStrokeActive} strokeWidth="1.8" />
          </marker>
          <marker id="er-zero-many" viewBox="0 0 18 14" refX="16" refY="7" markerWidth="14" markerHeight="12" orient="auto-start-reverse">
            <path d="M15 2L7 7l8 5" fill="none" className={styles.markerStrokeDefault} strokeWidth="1.35" />
            <circle cx="4" cy="7" r="2.6" className={`${styles.markerStrokeDefault} ${styles.markerFillCanvas}`} strokeWidth="1.35" />
          </marker>
          <marker id="er-zero-many-active" viewBox="0 0 18 14" refX="16" refY="7" markerWidth="14" markerHeight="12" orient="auto-start-reverse">
            <path d="M15 2L7 7l8 5" fill="none" className={styles.markerStrokeActive} strokeWidth="1.75" />
            <circle cx="4" cy="7" r="2.6" className={`${styles.markerStrokeActive} ${styles.markerFillCanvas}`} strokeWidth="1.75" />
          </marker>
        </defs>
      </svg>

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
        onPaneClick={() => {
          clearHoverState();
          onSelectObject(null);
        }}
        onMoveStart={clearHoverState}
        onEdgeMouseEnter={(_event, edge) => setHoveredEdgeId(edge.id)}
        onEdgeMouseLeave={(_event, edge) =>
          setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))
        }
        forceColorMode={theme}
        minZoom={0.1}
        maxZoom={2}
        fitViewOptions={FIT_VIEW_OPTIONS}
        onlyRenderVisibleElements={schema.objects.length >= 60}
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        {showMiniMap && (
          <MiniMap
            className={styles.miniMap}
            pannable
            zoomable
            position="top-right"
          />
        )}
      </ReactFlow>

      {schema.objects.length === 0 && (
        <div className={styles.emptySchemaNotice}>
          <p className={styles.emptySchemaTitle}>Esta base SQLite no contiene tablas ni vistas</p>
          <p className={styles.emptySchemaHint}>
            Probá abrir otro archivo o arrastrar una base con estructura definida.
          </p>
        </div>
      )}

      <div className={styles.controlsBar} role="toolbar" aria-label="Controles del diagrama">
        <button
          type="button"
          className={styles.controlButton}
          aria-label="Alejar"
          title="Alejar (-)"
          onClick={() => void zoomOut({ duration: 150 })}
        >
          <MinusIcon size={14} />
        </button>
        <button
          type="button"
          className={`${styles.controlButton} ${styles.zoomReadout}`}
          aria-label={`Zoom actual ${zoomPercent}%. Restablecer a 100%`}
          title="Restablecer zoom a 100% (0)"
          onClick={() => void zoomTo(1, { duration: 150 })}
          data-testid="er-zoom-readout"
        >
          {zoomPercent}%
        </button>
        <button
          type="button"
          className={styles.controlButton}
          aria-label="Acercar"
          title="Acercar (+)"
          onClick={() => void zoomIn({ duration: 150 })}
        >
          <PlusIcon size={14} />
        </button>
        <span className={styles.controlDivider} aria-hidden="true" />
        <button
          type="button"
          className={styles.controlButton}
          title="Encuadrar todo el diagrama (F)"
          onClick={() => void fitView(FIT_VIEW_OPTIONS)}
        >
          <FitViewIcon size={14} />
          <span>Encuadrar</span>
        </button>
        <button
          type="button"
          className={`${styles.controlButton} ${showMiniMap ? styles.controlButtonActive : ''}`}
          aria-label={showMiniMap ? 'Ocultar minimapa' : 'Mostrar minimapa'}
          aria-pressed={showMiniMap}
          title="Mostrar u ocultar minimapa"
          onClick={() => setShowMiniMap((prev) => !prev)}
        >
          <MapIcon size={14} />
        </button>
      </div>

      <div className={styles.telemetry} data-testid="er-telemetry" aria-live="polite">
        {formatTelemetry(baseModel.tableCount, baseModel.viewCount, baseModel.relationCount)}
      </div>
    </div>
  );
}

export function ErDiagramView(props: VisualizationModeProps) {
  const schemaKey = `${props.schema.sourceLabel}|${props.schema.loadedAtUtc}`;
  return (
    <ReactFlowProvider key={schemaKey}>
      <ErDiagramInner {...props} />
    </ReactFlowProvider>
  );
}
