import {
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import type { ErRelationFlowEdge } from './erGraphMapper';
import styles from './ErRelationEdge.module.css';

export function ErRelationEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<ErRelationFlowEdge>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 8,
  });

  const isActive = data?.isActive ?? false;
  const isMuted = data?.isMuted ?? false;
  const isNullable = data?.relation.isNullable ?? false;

  const markerStart = isActive
    ? isNullable
      ? 'url(#er-zero-many-active)'
      : 'url(#er-many-active)'
    : isNullable
      ? 'url(#er-zero-many)'
      : 'url(#er-many)';
  const markerEnd = isActive ? 'url(#er-one-active)' : 'url(#er-one)';

  const pathClassName = [
    styles.edgePath,
    isActive ? styles.edgeActive : '',
    isMuted ? styles.edgeMuted : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <path
        id={id}
        className={pathClassName}
        d={edgePath}
        markerStart={markerStart}
        markerEnd={markerEnd}
        data-testid="er-edge"
        data-active={isActive ? 'true' : 'false'}
      />
      <path className={styles.interactionPath} d={edgePath} />
      {isActive && data?.labelText && (
        <EdgeLabelRenderer>
          <div
            className={styles.microLabel}
            data-testid="er-edge-label"
            translate="no"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            {data.labelText}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
