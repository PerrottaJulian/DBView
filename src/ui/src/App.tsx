import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './App.module.css';
import { BridgeClient, BridgeClientError } from './bridge/client';
import type { DatabaseSchema, RecentConnectionEntry } from './bridge/protocol';
import { createDefaultBridgeTransport } from './bridge/transport';
import { DragDropOverlay } from './components/DragDropOverlay';
import { EmptyState } from './components/EmptyState';
import { ErrorOverlay, LoadingOverlay } from './components/StatusFeedback';
import { TopBar } from './components/TopBar';
import { getVisualizationMode } from './visualizations/registry';
import type { ThemeId } from './visualizations/types';

export interface AppProps {
  client?: BridgeClient;
}

type RetryTarget =
  | { kind: 'dialog' }
  | { kind: 'recent'; entry: RecentConnectionEntry }
  | { kind: 'dropped'; file: File };

type ErrorState = {
  code: string;
  message: string;
  retryTarget: RetryTarget | null;
};

let fallbackClient: BridgeClient | null = null;

function getFallbackClient(): BridgeClient {
  fallbackClient ??= new BridgeClient(createDefaultBridgeTransport());
  return fallbackClient;
}

function getInitialTheme(): ThemeId {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage?.getItem('dbview.theme');
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }

    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  }

  return 'light';
}

function applyThemeWithoutTransition(theme: ThemeId): void {
  const root = document.documentElement;
  root.classList.add('theme-switching');
  root.dataset.theme = theme;
  void root.offsetHeight;
  requestAnimationFrame(() => {
    root.classList.remove('theme-switching');
  });
}

export function App({ client }: AppProps) {
  const activeClient = client ?? getFallbackClient();
  const [theme, setTheme] = useState<ThemeId>(getInitialTheme);
  const [recents, setRecents] = useState<RecentConnectionEntry[]>([]);
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Leyendo esquema…');
  const [layoutBusyMessage, setLayoutBusyMessage] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<ErrorState | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    applyThemeWithoutTransition(theme);
    try {
      window.localStorage?.setItem('dbview.theme', theme);
    } catch {
      // Ignore storage quota/privacy restrictions.
    }
  }, [theme]);

  const refreshRecents = useCallback(async () => {
    try {
      const items = await activeClient.listRecents();
      setRecents(items);
    } catch {
      // Keep UI usable even if recents cannot be read.
    }
  }, [activeClient]);

  useEffect(() => {
    let cancelled = false;
    activeClient
      .listRecents()
      .then((items) => {
        if (!cancelled) {
          setRecents(items);
        }
      })
      .catch(() => {
        // Keep UI usable even if recents cannot be read.
      });

    return () => {
      cancelled = true;
    };
  }, [activeClient]);

  const presentError = useCallback((error: unknown, retryTarget: RetryTarget | null) => {
    if (error instanceof BridgeClientError) {
      setErrorState({
        code: error.code,
        message: error.message,
        retryTarget,
      });
      return;
    }

    setErrorState({
      code: 'UNEXPECTED_ERROR',
      message: 'No se pudo abrir la base SQLite seleccionada. Intentá nuevamente.',
      retryTarget,
    });
  }, []);

  const handleOpenDialog = useCallback(async () => {
    setErrorState(null);
    setLoadingMessage('Leyendo esquema…');
    setIsLoading(true);

    try {
      const outcome = await activeClient.pickAndOpenSqlite();
      if (!outcome.cancelled) {
        setSchema(outcome.data.schema);
        setSelectedObjectId(null);
        await refreshRecents();
      }
    } catch (error) {
      presentError(error, { kind: 'dialog' });
    } finally {
      setIsLoading(false);
    }
  }, [activeClient, presentError, refreshRecents]);

  const handleOpenRecent = useCallback(
    async (entry: RecentConnectionEntry) => {
      setErrorState(null);
      setLoadingMessage('Leyendo esquema…');
      setIsLoading(true);

      try {
        const result = await activeClient.openSqlitePath(entry.targetPath);
        setSchema(result.schema);
        setSelectedObjectId(null);
        await refreshRecents();
      } catch (error) {
        presentError(error, { kind: 'recent', entry });
      } finally {
        setIsLoading(false);
      }
    },
    [activeClient, presentError, refreshRecents],
  );

  const handleRemoveRecent = useCallback(
    async (id: string) => {
      try {
        await activeClient.removeRecent(id);
        setRecents((prev) => prev.filter((item) => item.id !== id));
      } catch {
        // Ignore non-critical recent deletion error.
      }
    },
    [activeClient],
  );

  const handleOpenDroppedFile = useCallback(
    async (file: File) => {
      setErrorState(null);
      setLoadingMessage('Leyendo esquema…');
      setIsLoading(true);

      try {
        const result = await activeClient.openDroppedSqlite(file);
        setSchema(result.schema);
        setSelectedObjectId(null);
        await refreshRecents();
      } catch (error) {
        presentError(error, { kind: 'dropped', file });
      } finally {
        setIsLoading(false);
      }
    },
    [activeClient, presentError, refreshRecents],
  );

  const handleRetryError = useCallback(() => {
    const target = errorState?.retryTarget;
    if (!target) {
      return;
    }

    if (target.kind === 'dialog') {
      void handleOpenDialog();
    } else if (target.kind === 'recent') {
      void handleOpenRecent(target.entry);
    } else {
      void handleOpenDroppedFile(target.file);
    }
  }, [errorState, handleOpenDialog, handleOpenDroppedFile, handleOpenRecent]);

  // Global drag-and-drop protection preventing WebView2 from navigating to file:///.
  useEffect(() => {
    const hasFiles = (event: DragEvent): boolean =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingFile(true);
    };

    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
    };

    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingFile(false);

      const file = event.dataTransfer?.files?.[0];
      if (file) {
        void handleOpenDroppedFile(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleOpenDroppedFile]);

  const handleLayoutStateChange = useCallback(
    (state: { busy: boolean; message?: string }) => {
      setLayoutBusyMessage(state.busy ? state.message ?? 'Calculando diagrama…' : null);
    },
    [],
  );

  const activeMode = getVisualizationMode('er');
  const ActiveModeComponent = activeMode?.Component;
  const activeBusyMessage = isLoading ? loadingMessage : layoutBusyMessage;

  return (
    <div className={styles.shell}>
      <TopBar
        schema={schema}
        theme={theme}
        environmentMode={activeClient.environmentMode}
        isBusy={isLoading}
        onOpenClick={() => void handleOpenDialog()}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      <div className={styles.workspace}>
        {schema && ActiveModeComponent ? (
          <ActiveModeComponent
            schema={schema}
            detailLevel="all"
            selectedObjectId={selectedObjectId}
            onSelectObject={setSelectedObjectId}
            theme={theme}
            onLayoutStateChange={handleLayoutStateChange}
          />
        ) : (
          <EmptyState
            recents={recents}
            isBusy={isLoading}
            onOpenDialog={() => void handleOpenDialog()}
            onOpenRecent={(entry) => void handleOpenRecent(entry)}
            onRemoveRecent={(id) => void handleRemoveRecent(id)}
          />
        )}

        {activeBusyMessage && !errorState && <LoadingOverlay message={activeBusyMessage} />}

        {errorState && (
          <ErrorOverlay
            code={errorState.code}
            message={errorState.message}
            canRetry={errorState.retryTarget !== null}
            onRetry={handleRetryError}
            onOpenAnother={() => void handleOpenDialog()}
            onDismiss={() => setErrorState(null)}
          />
        )}
      </div>

      {isDraggingFile && <DragDropOverlay />}
    </div>
  );
}

export default App;
