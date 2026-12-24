import type { RecentConnectionEntry } from '../bridge/protocol';
import { CloseIcon, FolderOpenIcon } from './Icons';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  recents: RecentConnectionEntry[];
  isBusy: boolean;
  onOpenDialog: () => void;
  onOpenRecent: (entry: RecentConnectionEntry) => void;
  onRemoveRecent: (id: string) => void;
}

export function EmptyState({
  recents,
  isBusy,
  onOpenDialog,
  onOpenRecent,
  onRemoveRecent,
}: EmptyStateProps) {
  return (
    <main className={styles.container}>
      <section className={styles.card} aria-labelledby="empty-state-title">
        <header className={styles.header}>
          <div className={styles.titleRow}>
            <h1 id="empty-state-title" className={styles.title}>
              Explorá un esquema SQL en segundos
            </h1>
          </div>
          <p className={styles.subtitle}>
            Abrí una base local en modo de solo lectura para visualizar tablas, vistas y relaciones.
          </p>
        </header>

        <div className={styles.dropZone}>
          <p className={styles.dropHint}>
            Arrastrá un archivo <span className={styles.dropHintMono} translate="no">.sqlite</span> o{' '}
            <span className={styles.dropHintMono} translate="no">.db</span> sobre esta ventana
          </p>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={onOpenDialog}
            disabled={isBusy}
          >
            <FolderOpenIcon size={16} />
            <span>Abrir archivo SQLite…</span>
          </button>
        </div>

        <section className={styles.recentsSection} aria-labelledby="recents-heading">
          <h2 id="recents-heading" className={styles.sectionHeading}>
            Bases recientes
          </h2>

          {recents.length === 0 ? (
            <p className={styles.emptyRecents}>Todavía no abriste bases en este equipo.</p>
          ) : (
            <ul className={styles.recentsList}>
              {recents.map((entry) => {
                const missing = entry.existsOnDisk === false;
                return (
                  <li key={entry.id} className={styles.recentRow}>
                    <button
                      type="button"
                      className={styles.recentOpenButton}
                      onClick={() => onOpenRecent(entry)}
                      disabled={isBusy || missing}
                      title={missing ? 'El archivo ya no se encuentra en esa ruta' : entry.targetPath}
                    >
                      <span className={styles.recentName} translate="no">
                        {entry.displayName}
                      </span>
                      <span className={styles.engineBadge}>SQLite</span>
                      {missing && <span className={styles.missingBadge}>No encontrado</span>}
                      <span className={styles.recentPath} translate="no">
                        {entry.targetPath}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.removeButton}
                      aria-label={`Quitar ${entry.displayName} de recientes`}
                      onClick={() => onRemoveRecent(entry.id)}
                      disabled={isBusy}
                    >
                      <CloseIcon size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <footer className={styles.footerActions}>
          <button type="button" className={styles.futureButton} disabled>
            Conectar servidor… (próximamente)
          </button>
          <span className={styles.privacyNote}>100% offline · Sin telemetría</span>
        </footer>
      </section>
    </main>
  );
}
