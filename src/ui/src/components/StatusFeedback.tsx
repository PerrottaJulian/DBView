import { ErrorIcon } from './Icons';
import styles from './StatusFeedback.module.css';

export interface LoadingOverlayProps {
  message: string;
}

export function LoadingOverlay({ message }: LoadingOverlayProps) {
  return (
    <div className={styles.overlay} role="status" aria-live="polite">
      <div className={styles.loadingPill}>
        <span className={styles.spinner} aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}

export interface ErrorOverlayProps {
  code: string;
  message: string;
  canRetry: boolean;
  onRetry: () => void;
  onOpenAnother: () => void;
  onDismiss: () => void;
}

export function ErrorOverlay({
  code,
  message,
  canRetry,
  onRetry,
  onOpenAnother,
  onDismiss,
}: ErrorOverlayProps) {
  return (
    <div className={styles.overlay} role="alert" aria-live="assertive">
      <div className={styles.errorCard}>
        <div className={styles.errorHeader}>
          <ErrorIcon size={18} />
          <span>No se pudo abrir la base de datos</span>
        </div>
        <p className={styles.errorMessage}>{message}</p>
        <span className={styles.errorCode} translate="no">
          Código: {code}
        </span>
        <div className={styles.errorActions}>
          {canRetry && (
            <button type="button" className={styles.primaryButton} onClick={onRetry}>
              Reintentar
            </button>
          )}
          <button type="button" className={styles.secondaryButton} onClick={onOpenAnother}>
            Abrir otro archivo…
          </button>
          <button type="button" className={styles.secondaryButton} onClick={onDismiss}>
            Volver
          </button>
        </div>
      </div>
    </div>
  );
}
