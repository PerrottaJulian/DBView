import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { TableIcon, ViewIcon } from '../../components/Icons';
import type { ConstellationFlowNode } from './constellationFlowTypes';
import type { ConstellationKeySummary } from './constellationLayout';
import styles from './ConstellationNode.module.css';

function formatKeyPillText(summary: ConstellationKeySummary, isView: boolean): string {
  const parts: string[] = [];
  if (summary.pkCount > 0) {
    parts.push(summary.pkCount === 1 ? 'PK' : `${summary.pkCount} PK`);
  }
  if (summary.fkCount > 0) {
    parts.push(`${summary.fkCount} FK`);
  }
  if (summary.ukCount > 0) {
    parts.push(`${summary.ukCount} UK`);
  }

  if (parts.length > 0) {
    if (summary.relationCount > 0) {
      return `${parts.join(' · ')} · ${summary.relationCount} rel.`;
    }
    return parts.join(' · ');
  }

  if (summary.relationCount > 0) {
    return `${summary.relationCount} rel.`;
  }

  return isView ? 'VISTA · Sin claves' : 'Sin claves';
}

function ConstellationNodeComponent({ data }: NodeProps<ConstellationFlowNode>) {
  const {
    model,
    detailLevel,
    showSchemaPrefix,
    isSelected,
    isHovered,
    isNeighbor,
    isDimmed,
  } = data;

  const { schemaObject, diameter, degree, isHub, keySummary } = model;
  const isView = schemaObject.kind === 'view';
  const showDegreeInside = !isView && diameter >= 52 && degree > 0;
  const fullName = showSchemaPrefix
    ? `${schemaObject.schema}.${schemaObject.name}`
    : schemaObject.name;

  const nodeClassName = [
    styles.node,
    isView ? styles.viewNode : '',
    isHub ? styles.hub : '',
    isSelected ? styles.selected : '',
    isDimmed ? styles.dimmed : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={nodeClassName}
      style={{ width: diameter, height: diameter }}
      data-testid="constellation-node"
      data-object-id={schemaObject.id}
      data-object-kind={schemaObject.kind}
      data-hub={isHub ? 'true' : 'false'}
      data-diameter={diameter}
      data-selected={isSelected ? 'true' : 'false'}
      data-hovered={isHovered ? 'true' : 'false'}
      data-neighbor={isNeighbor ? 'true' : 'false'}
      data-dimmed={isDimmed ? 'true' : 'false'}
    >
      <Handle
        type="target"
        position={Position.Top}
        className={styles.handle}
        isConnectable={false}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className={styles.handle}
        isConnectable={false}
      />

      <div className={styles.circle}>
        {isView ? (
          <ViewIcon size={diameter >= 52 ? 16 : 14} className={styles.viewIcon} />
        ) : (
          <>
            <TableIcon size={14} className={styles.tableIcon} />
            {showDegreeInside && <span className={styles.degreeBadge}>{degree}</span>}
          </>
        )}
      </div>

      <div className={styles.meta}>
        <span className={styles.label} translate="no" title={fullName}>
          {showSchemaPrefix && (
            <span className={styles.schemaPrefix}>{schemaObject.schema}.</span>
          )}
          {schemaObject.name}
        </span>

        {detailLevel === 'keys' && (
          <span
            className={`${styles.keyPill} ${isView ? styles.keyPillView : ''}`}
            data-testid="constellation-key-pill"
          >
            {isView && <ViewIcon size={9} />}
            <span>{formatKeyPillText(keySummary, isView)}</span>
          </span>
        )}
      </div>
    </div>
  );
}

export const ConstellationNode = memo(ConstellationNodeComponent);
