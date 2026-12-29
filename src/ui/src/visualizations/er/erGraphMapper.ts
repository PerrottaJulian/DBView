import type { Edge, Node } from '@xyflow/react';
import type { ColumnSchema, DatabaseSchema, ForeignKeyRelation, SchemaObject } from '../../bridge/protocol';
import type { DetailLevel } from '../types';

export const ER_MAX_VISIBLE_COLUMNS = 12;
export const ER_NODE_MIN_WIDTH = 220;
export const ER_NODE_MAX_WIDTH = 310;
const ER_HEADER_HEIGHT = 38;
const ER_ROW_HEIGHT = 26;
const ER_FOOTER_HEIGHT = 28;
const ER_HUB_MIN_OBJECTS = 50;
const ER_HUB_MIN_DEGREE = 3;

export interface ErObjectNodeData extends Record<string, unknown> {
  schemaObject: SchemaObject;
  detailLevel: DetailLevel;
  showSchemaPrefix: boolean;
  isHub: boolean;
  isSelected: boolean;
  isDimmed: boolean;
  isExpanded: boolean;
  highlightedColumnNames: string[];
  hoveredFkColumnName: string | null;
  onToggleExpand: (objectId: string) => void;
  onHoverFkColumn: (objectId: string, columnName: string | null) => void;
}

export type ErObjectFlowNode = Node<ErObjectNodeData, 'erObject'>;

export interface ErRelationEdgeData extends Record<string, unknown> {
  relation: ForeignKeyRelation;
  labelText: string;
  isActive: boolean;
  isMuted: boolean;
  isSelfLoop: boolean;
  selfLoopIndex: number;
}

export type ErRelationFlowEdge = Edge<ErRelationEdgeData, 'erRelation'>;

export interface ErGraphModel {
  nodes: ErObjectFlowNode[];
  edges: ErRelationFlowEdge[];
  adjacencyMap: Map<string, Set<string>>;
  hubObjectIds: Set<string>;
  tableCount: number;
  viewCount: number;
  relationCount: number;
}

export function getVisibleColumnsForDetail(
  schemaObject: SchemaObject,
  detailLevel: DetailLevel,
): ColumnSchema[] {
  if (detailLevel === 'names') {
    return [];
  }

  if (detailLevel === 'keys') {
    return schemaObject.columns.filter(
      (column) => column.isPrimaryKey || column.isForeignKey || column.isUnique,
    );
  }

  return schemaObject.columns;
}

export function estimateNodeDimensions(
  schemaObject: SchemaObject,
  detailLevel: DetailLevel,
  isExpanded: boolean,
): { width: number; height: number } {
  const longestColLength = schemaObject.columns.reduce(
    (max, column) => Math.max(max, column.name.length + column.dataType.length + 6),
    0,
  );
  const titleLength = schemaObject.name.length + (schemaObject.kind === 'view' ? 8 : 5);
  const charCount = detailLevel === 'names' ? titleLength : Math.max(titleLength, longestColLength);
  const estimatedWidth = Math.min(
    ER_NODE_MAX_WIDTH,
    Math.max(ER_NODE_MIN_WIDTH, 96 + charCount * 6.5),
  );

  if (detailLevel === 'names') {
    return { width: Math.round(estimatedWidth), height: ER_HEADER_HEIGHT };
  }

  const visibleColumns = getVisibleColumnsForDetail(schemaObject, detailLevel);
  if (visibleColumns.length === 0) {
    return { width: Math.round(estimatedWidth), height: ER_HEADER_HEIGHT + ER_ROW_HEIGHT + 6 };
  }

  const hasOverflow = detailLevel === 'all' && visibleColumns.length > ER_MAX_VISIBLE_COLUMNS;
  const renderedRows = hasOverflow && !isExpanded ? ER_MAX_VISIBLE_COLUMNS : visibleColumns.length;
  const footer = hasOverflow ? ER_FOOTER_HEIGHT : 0;

  return {
    width: Math.round(estimatedWidth),
    height: ER_HEADER_HEIGHT + renderedRows * ER_ROW_HEIGHT + footer + 6,
  };
}

export function formatRelationMicroLabel(relation: ForeignKeyRelation): string {
  const source = relation.sourceColumns.join(', ');
  const target = relation.targetColumns.filter(Boolean).join(', ') || 'PK';
  return `${source} → ${target}`;
}

export function buildErGraphModel(
  schema: DatabaseSchema,
  detailLevel: DetailLevel,
  options: {
    selectedObjectId?: string | null;
    expandedObjectIds?: Set<string>;
    positions?: Map<string, { x: number; y: number }>;
    onToggleExpand?: (objectId: string) => void;
    onHoverFkColumn?: (objectId: string, columnName: string | null) => void;
  } = {},
): ErGraphModel {
  const objectIds = new Set(schema.objects.map((obj) => obj.id));
  const distinctSchemas = new Set(schema.objects.map((obj) => obj.schema));
  const showSchemaPrefix =
    distinctSchemas.size > 1 ||
    (distinctSchemas.size === 1 && !distinctSchemas.has('main'));

  const adjacencyMap = new Map<string, Set<string>>();
  const degreeMap = new Map<string, number>();

  for (const obj of schema.objects) {
    adjacencyMap.set(obj.id, new Set());
    degreeMap.set(obj.id, 0);
  }

  const edges: ErRelationFlowEdge[] = [];
  const selfLoopCounters = new Map<string, number>();
  let tableCount = 0;
  let viewCount = 0;

  for (const obj of schema.objects) {
    if (obj.kind === 'view') {
      viewCount += 1;
    } else {
      tableCount += 1;
    }

    obj.foreignKeys.forEach((fk, index) => {
      if (!objectIds.has(fk.sourceObjectId) || !objectIds.has(fk.targetObjectId)) {
        return;
      }

      const isSelfLoop = fk.sourceObjectId === fk.targetObjectId;
      let selfLoopIndex = 0;
      if (isSelfLoop) {
        selfLoopIndex = selfLoopCounters.get(fk.sourceObjectId) ?? 0;
        selfLoopCounters.set(fk.sourceObjectId, selfLoopIndex + 1);
      }

      adjacencyMap.get(fk.sourceObjectId)?.add(fk.targetObjectId);
      adjacencyMap.get(fk.targetObjectId)?.add(fk.sourceObjectId);
      degreeMap.set(fk.sourceObjectId, (degreeMap.get(fk.sourceObjectId) ?? 0) + 1);
      if (!isSelfLoop) {
        degreeMap.set(fk.targetObjectId, (degreeMap.get(fk.targetObjectId) ?? 0) + 1);
      }

      const edgeId = `${fk.sourceObjectId}::${fk.name}::${index}`;
      edges.push({
        id: edgeId,
        type: 'erRelation',
        source: fk.sourceObjectId,
        target: fk.targetObjectId,
        data: {
          relation: fk,
          labelText: formatRelationMicroLabel(fk),
          isActive: false,
          isMuted: false,
          isSelfLoop,
          selfLoopIndex,
        },
      });
    });
  }

  const hubObjectIds = new Set<string>();
  if (schema.objects.length >= ER_HUB_MIN_OBJECTS) {
    for (const [id, degree] of degreeMap.entries()) {
      if (degree >= ER_HUB_MIN_DEGREE) {
        hubObjectIds.add(id);
      }
    }
  }

  const selectedId = options.selectedObjectId ?? null;
  const selectedNeighbors = selectedId ? adjacencyMap.get(selectedId) : undefined;
  const noopToggle = () => undefined;
  const noopHover = () => undefined;

  const nodes: ErObjectFlowNode[] = schema.objects.map((obj, index) => {
    const isExpanded = options.expandedObjectIds?.has(obj.id) ?? false;
    const dimensions = estimateNodeDimensions(obj, detailLevel, isExpanded);
    const fallbackX = (index % 4) * 340;
    const fallbackY = Math.floor(index / 4) * 260;
    const position = options.positions?.get(obj.id) ?? { x: fallbackX, y: fallbackY };
    const isSelected = selectedId === obj.id;
    const isNeighbor = selectedId !== null && (selectedNeighbors?.has(obj.id) ?? false);
    const isDimmed = selectedId !== null && !isSelected && !isNeighbor;

    return {
      id: obj.id,
      type: 'erObject',
      position,
      width: dimensions.width,
      height: dimensions.height,
      selected: isSelected,
      data: {
        schemaObject: obj,
        detailLevel,
        showSchemaPrefix,
        isHub: hubObjectIds.has(obj.id),
        isSelected,
        isDimmed,
        isExpanded,
        highlightedColumnNames: [],
        hoveredFkColumnName: null,
        onToggleExpand: options.onToggleExpand ?? noopToggle,
        onHoverFkColumn: options.onHoverFkColumn ?? noopHover,
      },
    };
  });

  return {
    nodes,
    edges,
    adjacencyMap,
    hubObjectIds,
    tableCount,
    viewCount,
    relationCount: edges.length,
  };
}
