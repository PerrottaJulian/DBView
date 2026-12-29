import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { DiamondIcon, KeyIcon, LinkIcon, TableIcon, ViewIcon } from '../../components/Icons';
import {
  ER_MAX_VISIBLE_COLUMNS,
  getVisibleColumnsForDetail,
  type ErObjectFlowNode,
} from './erGraphMapper';
import styles from './ErObjectNode.module.css';

function ErObjectNodeComponent({ data }: NodeProps<ErObjectFlowNode>) {
  const {
    schemaObject,
    detailLevel,
    showSchemaPrefix,
    isHub,
    isSelected,
    isDimmed,
    isExpanded,
    highlightedColumnNames,
    hoveredFkColumnName,
    onToggleExpand,
    onHoverFkColumn,
  } = data;

  const isView = schemaObject.kind === 'view';
  const allVisibleColumns = getVisibleColumnsForDetail(schemaObject, detailLevel);
  const hasOverflow =
    detailLevel === 'all' && allVisibleColumns.length > ER_MAX_VISIBLE_COLUMNS;
  const renderedColumns =
    hasOverflow && !isExpanded
      ? allVisibleColumns.slice(0, ER_MAX_VISIBLE_COLUMNS)
      : allVisibleColumns;
  const hiddenCount = Math.max(0, allVisibleColumns.length - ER_MAX_VISIBLE_COLUMNS);
  const highlightedSet = new Set(highlightedColumnNames.map((name) => name.toLowerCase()));

  const nodeClassName = [
    styles.node,
    isView ? styles.viewNode : '',
    isSelected ? styles.selected : '',
    isDimmed ? styles.dimmed : '',
    isHub ? styles.hub : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article
      className={nodeClassName}
      data-testid="er-node"
      data-object-id={schemaObject.id}
      data-object-kind={schemaObject.kind}
      data-selected={isSelected ? 'true' : 'false'}
      data-dimmed={isDimmed ? 'true' : 'false'}
    >
      <div className={styles.topAccentBar} aria-hidden="true" />

      <Handle
        type="target"
        position={Position.Left}
        className={styles.handle}
        isConnectable={false}
      />
      <Handle
        type="source"
        position={Position.Right}
        className={styles.handle}
        isConnectable={false}
      />

      <header
        className={[
          styles.header,
          isView ? styles.viewHeader : '',
          detailLevel === 'names' ? styles.headerCompact : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className={styles.titleGroup}>
          {isView ? (
            <ViewIcon size={14} className={styles.viewIcon} />
          ) : (
            <TableIcon size={14} className={styles.tableIcon} />
          )}
          <span
            className={styles.objectName}
            translate="no"
            title={showSchemaPrefix ? `${schemaObject.schema}.${schemaObject.name}` : schemaObject.name}
          >
            {showSchemaPrefix && (
              <span className={styles.schemaPrefix}>{schemaObject.schema}.</span>
            )}
            {schemaObject.name}
          </span>
        </div>

        {isView ? (
          <span className={`${styles.badge} ${styles.badgeView}`}>
            <ViewIcon size={10} />
            <span>VISTA</span>
          </span>
        ) : (
          <span
            className={styles.columnCount}
            title={`${schemaObject.columns.length} ${schemaObject.columns.length === 1 ? 'columna' : 'columnas'}`}
          >
            {schemaObject.columns.length}
          </span>
        )}
      </header>

      {detailLevel !== 'names' && (
        <div className={styles.body}>
          {renderedColumns.length === 0 ? (
            <div className={styles.emptyKeysRow}>
              {detailLevel === 'keys' ? 'Sin claves definidas' : 'Sin columnas'}
            </div>
          ) : (
            renderedColumns.map((column) => {
              const isFkHovered =
                hoveredFkColumnName !== null &&
                hoveredFkColumnName.toLowerCase() === column.name.toLowerCase();
              const isTargetHighlighted = highlightedSet.has(column.name.toLowerCase());
              const rowClassName = [
                styles.row,
                isFkHovered ? styles.rowFkHovered : '',
                isTargetHighlighted ? styles.rowTargetHighlighted : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <div
                  key={`${column.ordinal}-${column.name}`}
                  className={rowClassName}
                  data-column-name={column.name}
                  data-highlighted={isFkHovered || isTargetHighlighted ? 'true' : 'false'}
                  onMouseEnter={
                    column.isForeignKey
                      ? () => onHoverFkColumn(schemaObject.id, column.name)
                      : undefined
                  }
                  onMouseLeave={
                    column.isForeignKey
                      ? () => onHoverFkColumn(schemaObject.id, null)
                      : undefined
                  }
                >
                  <div className={styles.columnLeft}>
                    {(column.isPrimaryKey || column.isForeignKey || column.isUnique) && (
                      <span className={styles.badgesGroup}>
                        {column.isPrimaryKey && (
                          <span className={`${styles.badge} ${styles.badgePk}`} title="Clave primaria">
                            <KeyIcon size={9} />
                            <span>PK</span>
                          </span>
                        )}
                        {column.isForeignKey && (
                          <span className={`${styles.badge} ${styles.badgeFk}`} title="Clave foránea">
                            <LinkIcon size={9} />
                            <span>FK</span>
                          </span>
                        )}
                        {column.isUnique && !column.isPrimaryKey && (
                          <span className={`${styles.badge} ${styles.badgeUk}`} title="Restricción única">
                            <DiamondIcon size={9} />
                            <span>UK</span>
                          </span>
                        )}
                      </span>
                    )}
                    <span className={styles.columnName} translate="no" title={column.name}>
                      {column.name}
                    </span>
                  </div>

                  <div className={styles.columnRight}>
                    {column.isNullable && (
                      <span className={styles.nullableMark} title="Admite NULL">
                        ?
                      </span>
                    )}
                    <span className={styles.columnType} translate="no" title={column.dataType || 'sin tipo'}>
                      {column.dataType || '—'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {hasOverflow && (
        <button
          type="button"
          className={`${styles.expandButton} nodrag nopan`}
          onClick={(event) => {
            event.stopPropagation();
            onToggleExpand(schemaObject.id);
          }}
          aria-expanded={isExpanded}
        >
          {isExpanded
            ? 'Mostrar menos ▴'
            : `+ ${hiddenCount} ${hiddenCount === 1 ? 'columna más' : 'columnas más'} ▾`}
        </button>
      )}
    </article>
  );
}

export const ErObjectNode = memo(ErObjectNodeComponent);
