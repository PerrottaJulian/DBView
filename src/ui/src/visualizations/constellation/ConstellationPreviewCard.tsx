import {
  DiamondIcon,
  KeyIcon,
  LinkIcon,
  TableIcon,
  ViewIcon,
} from '../../components/Icons';
import type {
  ConstellationClusterKind,
  ConstellationNodeModel,
} from './constellationLayout';
import styles from './ConstellationPreviewCard.module.css';

const MAX_PREVIEW_KEYS = 8;
const MAX_PREVIEW_NEIGHBORS = 6;

function renderClusterLabel(kind: ConstellationClusterKind, label: string) {
  if (kind === 'core' && label.startsWith('Núcleo: ')) {
    const tableName = label.slice('Núcleo: '.length);
    return (
      <>
        Núcleo: <span translate="no">{tableName}</span>
      </>
    );
  }

  if (kind === 'schema') {
    return <span translate="no">{label}</span>;
  }

  return label;
}

export interface ConstellationPreviewCardProps {
  node: ConstellationNodeModel;
  showSchemaPrefix: boolean;
  neighborNames: string[];
}

export function ConstellationPreviewCard({
  node,
  showSchemaPrefix,
  neighborNames,
}: ConstellationPreviewCardProps) {
  const { schemaObject, clusterKind, clusterLabel, outDegree, inDegree } = node;
  const isView = schemaObject.kind === 'view';

  const keyColumns = schemaObject.columns.filter(
    (col) => col.isPrimaryKey || col.isForeignKey || col.isUnique,
  );
  const visibleKeys = keyColumns.slice(0, MAX_PREVIEW_KEYS);
  const hiddenKeysCount = Math.max(0, keyColumns.length - MAX_PREVIEW_KEYS);

  const visibleNeighbors = neighborNames.slice(0, MAX_PREVIEW_NEIGHBORS);
  const hiddenNeighborsCount = Math.max(0, neighborNames.length - MAX_PREVIEW_NEIGHBORS);

  const outLabel = outDegree === 1 ? 'saliente' : 'salientes';
  const inLabel = inDegree === 1 ? 'entrante' : 'entrantes';

  return (
    <aside
      className={styles.card}
      aria-label={`Vista rápida de ${schemaObject.name}`}
      data-testid="constellation-preview-card"
      data-object-id={schemaObject.id}
    >
      <header className={`${styles.header} ${isView ? styles.viewHeader : ''}`}>
        <div className={styles.headerTop}>
          <h3 className={styles.title} translate="no">
            {showSchemaPrefix && (
              <span className={styles.schemaPrefix}>{schemaObject.schema}.</span>
            )}
            {schemaObject.name}
          </h3>
          <span className={`${styles.kindBadge} ${isView ? styles.kindBadgeView : ''}`}>
            {isView ? <ViewIcon size={10} /> : <TableIcon size={10} />}
            <span>{isView ? 'VISTA' : 'TABLA'}</span>
          </span>
        </div>

        <div className={styles.metaRow}>
          <span className={styles.clusterName}>
            {renderClusterLabel(clusterKind, clusterLabel)}
          </span>
        </div>

        <div className={styles.stats}>
          {outDegree} {outLabel} · {inDegree} {inLabel}
        </div>
      </header>

      <div className={styles.section}>
        <span className={styles.sectionTitle}>Columnas clave</span>
        {visibleKeys.length === 0 ? (
          <span className={styles.emptyText}>Sin claves definidas</span>
        ) : (
          <div className={styles.keyList}>
            {visibleKeys.map((column) => (
              <div key={`${column.ordinal}-${column.name}`} className={styles.keyRow}>
                <div className={styles.keyLeft}>
                  <span className={styles.badgesGroup}>
                    {column.isPrimaryKey && (
                      <span className={`${styles.badge} ${styles.badgePk}`}>
                        <KeyIcon size={9} />
                        <span>PK</span>
                      </span>
                    )}
                    {column.isForeignKey && (
                      <span className={`${styles.badge} ${styles.badgeFk}`}>
                        <LinkIcon size={9} />
                        <span>FK</span>
                      </span>
                    )}
                    {column.isUnique && !column.isPrimaryKey && (
                      <span className={`${styles.badge} ${styles.badgeUk}`}>
                        <DiamondIcon size={9} />
                        <span>UK</span>
                      </span>
                    )}
                  </span>
                  <span className={styles.columnName} translate="no">
                    {column.name}
                  </span>
                </div>
                <span className={styles.columnType} translate="no">
                  {column.dataType || '—'}
                </span>
              </div>
            ))}
            {hiddenKeysCount > 0 && (
              <span className={styles.moreCount}>+ {hiddenKeysCount} más</span>
            )}
          </div>
        )}
      </div>

      {visibleNeighbors.length > 0 && (
        <div className={styles.section}>
          <span className={styles.sectionTitle}>Conexiones</span>
          <div className={styles.neighborList}>
            {visibleNeighbors.map((neighborName) => (
              <span key={neighborName} className={styles.neighborChip} translate="no">
                {neighborName}
              </span>
            ))}
            {hiddenNeighborsCount > 0 && (
              <span className={styles.moreCount}>+ {hiddenNeighborsCount} más</span>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
