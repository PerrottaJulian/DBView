import type {
  DetailLevel,
  VisualizationModeDefinition,
  VisualizationModeId,
} from '../visualizations/types';
import { ConstellationIcon, DiagramIcon } from './Icons';
import styles from './ViewControlCapsule.module.css';

export interface ViewControlCapsuleProps {
  modes: VisualizationModeDefinition[];
  activeModeId: VisualizationModeId;
  detailLevel: DetailLevel;
  onSelectMode: (modeId: VisualizationModeId) => void;
  onSelectDetailLevel: (level: DetailLevel) => void;
}

interface DetailOption {
  level: DetailLevel;
  label: string;
  title: string;
}

const DETAIL_OPTIONS: readonly DetailOption[] = [
  { level: 'names', label: 'Nombres', title: 'Solo nombres (1)' },
  { level: 'keys', label: 'Claves', title: 'Solo claves (2)' },
  { level: 'all', label: 'Todo', title: 'Todas las columnas (3)' },
];

function renderModeIcon(modeId: VisualizationModeId) {
  if (modeId === 'constellation') {
    return <ConstellationIcon size={14} className={styles.modeIcon} />;
  }
  return <DiagramIcon size={14} className={styles.modeIcon} />;
}

export function ViewControlCapsule({
  modes,
  activeModeId,
  detailLevel,
  onSelectMode,
  onSelectDetailLevel,
}: ViewControlCapsuleProps) {
  return (
    <div
      className={styles.capsule}
      role="toolbar"
      aria-label="Controles de visualización"
      data-testid="view-control-capsule"
    >
      {modes.length > 0 && (
        <>
          <div className={styles.group} role="group" aria-label="Modo de visualización">
            {modes.map((mode) => {
              const isActive = mode.id === activeModeId;
              return (
                <button
                  key={mode.id}
                  type="button"
                  className={`${styles.segmentButton} ${isActive ? styles.segmentButtonActive : ''}`}
                  aria-pressed={isActive}
                  data-mode-id={mode.id}
                  title={`${mode.label} (M)`}
                  onClick={() => onSelectMode(mode.id)}
                >
                  {renderModeIcon(mode.id)}
                  <span>{mode.shortLabel}</span>
                </button>
              );
            })}
          </div>
          <span className={styles.divider} aria-hidden="true" />
        </>
      )}

      <div className={styles.group} role="group" aria-label="Nivel de detalle">
        {DETAIL_OPTIONS.map((option) => {
          const isActive = option.level === detailLevel;
          return (
            <button
              key={option.level}
              type="button"
              className={`${styles.segmentButton} ${isActive ? styles.segmentButtonActive : ''}`}
              aria-pressed={isActive}
              data-detail-level={option.level}
              title={option.title}
              onClick={() => onSelectDetailLevel(option.level)}
            >
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
