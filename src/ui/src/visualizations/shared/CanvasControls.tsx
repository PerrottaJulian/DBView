import { FitViewIcon, MapIcon, MinusIcon, PlusIcon } from '../../components/Icons';
import styles from './CanvasControls.module.css';

export interface CanvasControlsProps {
  zoomPercent: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitView: () => void;
  showMiniMap?: boolean;
  onToggleMiniMap?: () => void;
  telemetryText: string;
  toolbarAriaLabel?: string;
  zoomReadoutTestId?: string;
  telemetryTestId?: string;
}

export function CanvasControls({
  zoomPercent,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitView,
  showMiniMap = false,
  onToggleMiniMap,
  telemetryText,
  toolbarAriaLabel = 'Controles del diagrama',
  zoomReadoutTestId,
  telemetryTestId,
}: CanvasControlsProps) {
  return (
    <>
      <div className={styles.controlsBar} role="toolbar" aria-label={toolbarAriaLabel}>
        <button
          type="button"
          className={styles.controlButton}
          aria-label="Alejar"
          title="Alejar (-)"
          onClick={onZoomOut}
        >
          <MinusIcon size={14} />
        </button>
        <button
          type="button"
          className={`${styles.controlButton} ${styles.zoomReadout}`}
          aria-label={`Zoom actual ${zoomPercent}%. Restablecer a 100%`}
          title="Restablecer zoom a 100% (0)"
          onClick={onResetZoom}
          data-testid={zoomReadoutTestId}
        >
          {zoomPercent}%
        </button>
        <button
          type="button"
          className={styles.controlButton}
          aria-label="Acercar"
          title="Acercar (+)"
          onClick={onZoomIn}
        >
          <PlusIcon size={14} />
        </button>
        <span className={styles.controlDivider} aria-hidden="true" />
        <button
          type="button"
          className={styles.controlButton}
          aria-label="Encuadrar"
          title="Encuadrar todo el diagrama (F)"
          onClick={onFitView}
        >
          <FitViewIcon size={14} />
          <span className={styles.fitLabel}>Encuadrar</span>
        </button>
        {onToggleMiniMap && (
          <button
            type="button"
            className={`${styles.controlButton} ${showMiniMap ? styles.controlButtonActive : ''}`}
            aria-label={showMiniMap ? 'Ocultar minimapa' : 'Mostrar minimapa'}
            aria-pressed={showMiniMap}
            title="Mostrar u ocultar minimapa"
            onClick={onToggleMiniMap}
          >
            <MapIcon size={14} />
          </button>
        )}
      </div>

      <div className={styles.telemetry} data-testid={telemetryTestId} aria-live="polite">
        {telemetryText}
      </div>
    </>
  );
}
