import type { Edge, Node } from '@xyflow/react';
import type { DetailLevel } from '../types';
import type {
  ConstellationEdgeModel,
  ConstellationNodeModel,
} from './constellationLayout';

export interface ConstellationFlowNodeData extends Record<string, unknown> {
  model: ConstellationNodeModel;
  detailLevel: DetailLevel;
  showSchemaPrefix: boolean;
  isSelected: boolean;
  isHovered: boolean;
  isNeighbor: boolean;
  isDimmed: boolean;
}

export type ConstellationFlowNode = Node<ConstellationFlowNodeData, 'constellationNode'>;

export interface ConstellationFlowEdgeData extends Record<string, unknown> {
  edgeModel: ConstellationEdgeModel;
  sourceRadius: number;
  targetRadius: number;
  isActive: boolean;
  isDirectHover: boolean;
  isDimmed: boolean;
}

export type ConstellationFlowEdge = Edge<ConstellationFlowEdgeData, 'constellationEdge'>;
