import { useCallback, useEffect, useRef, useState } from 'react';
import type { DatabaseSchema } from '../bridge/protocol';
import type { ThemeId } from '../visualizations/types';
import {
  CloseIcon,
  DatabaseIcon,
  FolderOpenIcon,
  LockIcon,
  WarningIcon,
} from './Icons';
import { ThemePicker } from './ThemePicker';
import styles from './TopBar.module.css';

export interface TopBarProps {
  schema: DatabaseSchema | null;
  theme: ThemeId;
  environmentMode: 'webview2' | 'mock';
  isBusy: boolean;
  onOpenClick: () => void;
  onSelectTheme: (theme: ThemeId) => void;
}

export function TopBar({
  schema,
  theme,
  environmentMode,
  isBusy,
  onOpenClick,
  onSelectTheme,
}: TopBarProps) {
  const [warningsOpenForSchema, setWarningsOpenForSchema] = useState<DatabaseSchema | null>(null);
  const warningsRef = useRef<HTMLDivElement>(null);
  const warningsTriggerRef = useRef<HTMLButtonElement>(null);
  const warningsOpen = schema !== null && warningsOpenForSchema === schema;

  const closeWarnings = useCallback((restoreFocus: boolean) => {
    setWarningsOpenForSchema(null);
    if (restoreFocus) {
      warningsTriggerRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!warningsOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeWarnings(true);
      }
    };

    const onPointerDown = (event: MouseEvent) => {
      if (warningsRef.current && !warningsRef.current.contains(event.target as Node)) {
        closeWarnings(false);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [warningsOpen, closeWarnings]);

  const warningCount = schema?.warnings.length ?? 0;

  return (
    <header className={styles.topBar}>
      <div className={styles.leftGroup}>
        <div className={styles.brand}>
          <span className={styles.logoMark}>
            <DatabaseIcon size={14} />
          </span>
          <span>DbView</span>
        </div>

        {schema && (
          <>
            <span className={styles.separator} aria-hidden="true" />
            <span className={styles.dbName} translate="no" title={schema.sourceLabel}>
              {schema.name}
            </span>
            <span className={styles.readOnlyBadge} title="La base se abre en modo estricto de solo lectura">
              <LockIcon size={10} />
              <span>Solo lectura</span>
            </span>
          </>
        )}

        <button
          type="button"
          className={styles.openButton}
          onClick={onOpenClick}
          disabled={isBusy}
        >
          <FolderOpenIcon size={14} />
          <span>Abrir…</span>
        </button>

        {schema && warningCount > 0 && (
          <div className={styles.warningsWrapper} ref={warningsRef}>
            <button
              ref={warningsTriggerRef}
              type="button"
              className={styles.warningsButton}
              aria-expanded={warningsOpen}
              aria-label={`Ver ${warningCount} ${warningCount === 1 ? 'advertencia' : 'advertencias'}`}
              onClick={() => setWarningsOpenForSchema((prev) => (prev === schema ? null : schema))}
            >
              <WarningIcon size={12} />
              <span>
                {warningCount} {warningCount === 1 ? 'advertencia' : 'advertencias'}
              </span>
            </button>

            {warningsOpen && (
              <div className={styles.warningsPopover} role="dialog" aria-label="Advertencias de lectura">
                <div className={styles.warningsHeader}>
                  <span>Advertencias no fatales</span>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label="Cerrar advertencias"
                    onClick={() => closeWarnings(true)}
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>
                <ul className={styles.warningsList}>
                  {schema.warnings.map((warning, idx) => (
                    <li key={`${warning.code}-${warning.objectId ?? idx}`} className={styles.warningItem}>
                      <span className={styles.warningCode} translate="no">
                        {warning.code}
                      </span>
                      <span>{warning.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <div className={styles.rightGroup}>
        {environmentMode === 'mock' && (
          <span className={styles.modeBadge} title="Sin conexión al host nativo WebView2; usando datos sintéticos locales">
            Modo simulado
          </span>
        )}
        <ThemePicker theme={theme} onSelectTheme={onSelectTheme} />
      </div>
    </header>
  );
}
