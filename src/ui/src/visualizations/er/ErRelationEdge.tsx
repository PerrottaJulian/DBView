import {
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import type { ErRelationFlowEdge } from './erGraphMapper';
import styles from './ErRelationEdge.module.css';

function buildSelfLoopPath(
  anchorX: number,
  anchorY: number,
  selfLoopIndex: number,
): { path: string; labelX: number; labelY: number } {
  const halfSpan = 16;
  const loopOut = 42 + selfLoopIndex * 22;
  const r = 8;
  const yOut = anchorY + halfSpan;
  const yIn = anchorY - halfSpan;
  const xRight = anchorX + loopOut;

  const path = [
    `M ${anchorX} ${yOut}`,
    `L ${xRight - r} ${yOut}`,
    `A ${r} ${r} 0 0 0 ${xRight} ${yOut - r}`,
    `L ${xRight} ${yIn + r}`,
    `A ${r} ${r} 0 0 0 ${xRight - r} ${yIn}`,
    `L ${anchorX} ${yIn}`,
  ].join(' ');

  return {
    path,
    labelX: xRight + 10,
    labelY: anchorY,
  };
}

export function ErRelationEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<ErRelationFlowEdge>) {
  const isSelfLoop = data?.isSelfLoop ?? source === target;

  const geometry = isSelfLoop
    ? buildSelfLoopPath(sourceX, sourceY, data?.selfLoopIndex ?? 0)
    : (() => {
        const [path, labelX, labelY] = getSmoothStepPath({
          sourceX,
          sourceY,
          targetX,
          targetY,
          sourcePosition,
          targetPosition,
          borderRadius: 8,
        });
        return { path, labelX, labelY };
      })();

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

  const labelTransform = isSelfLoop
    ? `translate(0, -50%) translate(${geometry.labelX}px, ${geometry.labelY}px)`
    : `translate(-50%, -50%) translate(${geometry.labelX}px, ${geometry.labelY}px)`;

  return (
    <>
      <path
        id={id}
        className={pathClassName}
        d={geometry.path}
        markerStart={markerStart}
        markerEnd={markerEnd}
        data-testid="er-edge"
        data-active={isActive ? 'true' : 'false'}
        data-self-loop={isSelfLoop ? 'true' : 'false'}
      />
      <path
        className={`react-flow__edge-interaction ${styles.interactionPath}`}
        d={geometry.path}
      />
      {isActive && data?.labelText && (
        <EdgeLabelRenderer>
          <div
            className={styles.microLabel}
            data-testid="er-edge-label"
            translate="no"
            style={{ transform: labelTransform }}
          >
            {data.labelText}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
