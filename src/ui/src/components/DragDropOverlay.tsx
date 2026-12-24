import { DatabaseIcon } from './Icons';
import styles from './DragDropOverlay.module.css';

export function DragDropOverlay() {
  return (
    <div className={styles.overlay} role="status" aria-live="polite">
      <div className={styles.frame}>
        <DatabaseIcon size={28} className={styles.icon} />
        <p className={styles.title}>Soltá el archivo para explorar el esquema</p>
        <p className={styles.hint}>
          Se abrirá en modo de solo lectura (.sqlite, .db, .sqlite3 o .db3).
        </p>
      </div>
    </div>
  );
}
