import { EdgeLabelRenderer, type EdgeProps } from '@xyflow/react';
import type { ForeignKeyRelation } from '../../bridge/protocol';
import type { ConstellationFlowEdge } from './constellationFlowTypes';
import styles from './ConstellationEdge.module.css';

interface EdgeGeometry {
  path: string;
  labelX: number;
  labelY: number;
}

function buildSelfLoopGeometry(cx: number, cy: number, radius: number): EdgeGeometry {
  const startAngle = -Math.PI * 0.34;
  const endAngle = Math.PI * 0.08;
  const loopOut = Math.max(28, radius * 0.95);
  const perimeterR = radius + 1;

  const sx = cx + Math.cos(startAngle) * perimeterR;
  const sy = cy + Math.sin(startAngle) * perimeterR;
  const ex = cx + Math.cos(endAngle) * perimeterR;
  const ey = cy + Math.sin(endAngle) * perimeterR;

  const c1x = cx + Math.cos(startAngle) * (radius + loopOut);
  const c1y = cy + Math.sin(startAngle) * (radius + loopOut);
  const c2x = cx + Math.cos(endAngle) * (radius + loopOut);
  const c2y = cy + Math.sin(endAngle) * (radius + loopOut);

  const path = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`;
  const midX = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * ex;
  const midY = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ey;

  return {
    path,
    labelX: midX + 10,
    labelY: midY,
  };
}

function buildFloatingBezierGeometry(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourceRadius: number,
  targetRadius: number,
): EdgeGeometry {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const dist = Math.hypot(dx, dy);

  if (dist < 1e-3) {
    return {
      path: `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`,
      labelX: sourceX,
      labelY: sourceY,
    };
  }

  const ux = dx / dist;
  const uy = dy / dist;
  const pad = 1;
  const canClip = dist > sourceRadius + targetRadius + pad * 2;

  const sx = canClip ? sourceX + ux * (sourceRadius + pad) : sourceX;
  const sy = canClip ? sourceY + uy * (sourceRadius + pad) : sourceY;
  const ex = canClip ? targetX - ux * (targetRadius + pad) : targetX;
  const ey = canClip ? targetY - uy * (targetRadius + pad) : targetY;

  const span = Math.hypot(ex - sx, ey - sy);
  const curveOffset = Math.min(44, Math.max(12, span * 0.14));
  const px = -uy;
  const py = ux;

  const mx = (sx + ex) / 2;
  const my = (sy + ey) / 2;
  const ctrlX = mx + px * curveOffset;
  const ctrlY = my + py * curveOffset;

  const labelX = 0.25 * sx + 0.5 * ctrlX + 0.25 * ex;
  const labelY = 0.25 * sy + 0.5 * ctrlY + 0.25 * ey;

  return {
    path: `M ${sx} ${sy} Q ${ctrlX} ${ctrlY} ${ex} ${ey}`,
    labelX,
    labelY,
  };
}

function formatConsolidatedSummary(relations: readonly ForeignKeyRelation[]): string | null {
  if (relations.length <= 1) {
    return null;
  }

  const maxShown = 2;
  const pairs = relations.slice(0, maxShown).map((rel) => {
    const src = rel.sourceColumns.join(', ');
    const dst = rel.targetColumns.filter(Boolean).join(', ') || 'PK';
    return `${src} → ${dst}`;
  });
  const remaining = relations.length - maxShown;
  return remaining > 0 ? `${pairs.join(' · ')} (+${remaining})` : pairs.join(' · ');
}

export function ConstellationEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<ConstellationFlowEdge>) {
  const edgeModel = data?.edgeModel;
  const isSelfLoop = edgeModel?.isSelfLoop ?? source === target;
  const sourceRadius = data?.sourceRadius ?? 24;
  const targetRadius = data?.targetRadius ?? 24;

  const geometry = isSelfLoop
    ? buildSelfLoopGeometry(sourceX, sourceY, sourceRadius)
    : buildFloatingBezierGeometry(
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourceRadius,
        targetRadius,
      );

  const isActive = data?.isActive ?? false;
  const isDirectHover = data?.isDirectHover ?? false;
  const isDimmed = data?.isDimmed ?? false;

  const pathClassName = [
    styles.edgePath,
    isActive ? styles.edgeActive : '',
    isDimmed ? styles.edgeDimmed : '',
  ]
    .filter(Boolean)
    .join(' ');

  const labelTransform = isSelfLoop
    ? `translate(0, -50%) translate(${geometry.labelX}px, ${geometry.labelY}px)`
    : `translate(-50%, -50%) translate(${geometry.labelX}px, ${geometry.labelY}px)`;

  const consolidatedSummary = edgeModel
    ? formatConsolidatedSummary(edgeModel.relations)
    : null;

  return (
    <>
      <path
        id={id}
        className={pathClassName}
        d={geometry.path}
        data-testid="constellation-edge"
        data-active={isActive ? 'true' : 'false'}
        data-self-loop={isSelfLoop ? 'true' : 'false'}
        data-relation-count={edgeModel?.relationCount ?? 1}
      />
      <path
        className={`react-flow__edge-interaction ${styles.interactionPath}`}
        d={geometry.path}
      />
      {isDirectHover && edgeModel && (
        <EdgeLabelRenderer>
          <div
            className={styles.microLabel}
            data-testid="constellation-edge-label"
            translate="no"
            style={{ transform: labelTransform }}
          >
            <span className={styles.microLabelTitle}>{edgeModel.labelText}</span>
            {consolidatedSummary && (
              <span className={styles.microLabelSummary}>{consolidatedSummary}</span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
