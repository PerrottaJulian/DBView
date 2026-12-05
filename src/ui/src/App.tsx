import { useState } from 'react';
import styles from './App.module.css';
import { BridgeClient, BridgeClientError } from './bridge/client';
import type { PingResult } from './bridge/protocol';
import { createDefaultBridgeTransport } from './bridge/transport';

export interface AppProps {
  client?: BridgeClient;
}

type ConnectionState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; result: PingResult }
  | { status: 'error'; code: string; message: string };

let fallbackClient: BridgeClient | null = null;

function getFallbackClient(): BridgeClient {
  fallbackClient ??= new BridgeClient(createDefaultBridgeTransport());
  return fallbackClient;
}

export function App({ client }: AppProps) {
  const [connectionState, setConnectionState] = useState<ConnectionState>({ status: 'idle' });

  const activeClient = client ?? getFallbackClient();
  const isHostMode = activeClient.environmentMode === 'webview2';

  async function handlePingClick(): Promise<void> {
    if (connectionState.status === 'loading') {
      return;
    }

    setConnectionState({ status: 'loading' });

    try {
      const result = await activeClient.ping('Verificación Fase 1');
      setConnectionState({ status: 'success', result });
    } catch (error) {
      if (error instanceof BridgeClientError) {
        setConnectionState({
          status: 'error',
          code: error.code,
          message: error.message,
        });
        return;
      }

      setConnectionState({
        status: 'error',
        code: 'UNEXPECTED_ERROR',
        message: 'No se pudo completar la prueba de conexión con el host.',
      });
    }
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brandGroup}>
          <span className={styles.logoMark} aria-hidden="true">
            DB
          </span>
          <h1 className={styles.brandName}>DbView</h1>
          <span className={styles.protocolTag}>Puente v1.0</span>
        </div>

        <div
          className={`${styles.environmentBadge} ${
            isHostMode ? styles.environmentHost : styles.environmentMock
          }`}
          aria-label={
            isHostMode ? 'Entorno: Host local WebView2' : 'Entorno: Modo simulado en navegador'
          }
        >
          <span aria-hidden="true">{isHostMode ? '●' : '◆'}</span>
          <span>{isHostMode ? 'Host local (WebView2)' : 'Modo simulado (navegador)'}</span>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="skeleton-heading">
          <div>
            <h2 id="skeleton-heading" className={styles.title}>
              Esqueleto de escritorio operativo
            </h2>
            <p className={styles.subtitle}>
              Aplicación local 100% offline. Probá el canal tipado JSON entre la interfaz React y el
              host WinForms en .NET 10 antes de sumar motores SQL en la Fase 2.
            </p>
          </div>

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => void handlePingClick()}
              disabled={connectionState.status === 'loading'}
            >
              {connectionState.status === 'loading'
                ? 'Consultando al host...'
                : 'Probar conexión con el host (ping)'}
            </button>
          </div>

          <div
            className={`${styles.statusPanel} ${
              connectionState.status === 'success'
                ? styles.statusSuccess
                : connectionState.status === 'error'
                  ? styles.statusError
                  : ''
            }`}
            role="status"
            aria-live="polite"
          >
            {connectionState.status === 'idle' && (
              <>
                <div className={styles.statusHeader}>
                  <span aria-hidden="true">○</span>
                  <span>Sin verificar todavía</span>
                </div>
                <p className={styles.statusMessage}>
                  Presioná el botón para enviar un comando <code>host.ping</code> y esperar la
                  respuesta <code>host.pong</code>.
                </p>
              </>
            )}

            {connectionState.status === 'loading' && (
              <>
                <div className={styles.statusHeader}>
                  <span aria-hidden="true">◔</span>
                  <span>Esperando respuesta del host...</span>
                </div>
                <p className={styles.statusMessage}>
                  Enviando mensaje <code>host.ping</code> por el puente versionado v1.0.
                </p>
              </>
            )}

            {connectionState.status === 'success' && (
              <>
                <div className={styles.statusHeader}>
                  <span aria-hidden="true">✓</span>
                  <span>Conexión verificada (host.pong)</span>
                </div>
                <p className={styles.statusMessage}>{connectionState.result.pong.message}</p>
                <dl className={styles.metaGrid}>
                  <div className={styles.metaItem}>
                    <dt className={styles.metaLabel}>Protocolo</dt>
                    <dd className={styles.metaValue}>
                      v{connectionState.result.pong.protocolVersion}
                    </dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt className={styles.metaLabel}>Host</dt>
                    <dd className={styles.metaValue}>{connectionState.result.pong.hostVersion}</dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt className={styles.metaLabel}>Runtime</dt>
                    <dd className={styles.metaValue}>{connectionState.result.pong.runtime}</dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt className={styles.metaLabel}>Latencia</dt>
                    <dd className={styles.metaValue}>{connectionState.result.latencyMs} ms</dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt className={styles.metaLabel}>Hora UTC del host</dt>
                    <dd className={styles.metaValue}>
                      {connectionState.result.pong.serverTimestampUtc}
                    </dd>
                  </div>
                </dl>
              </>
            )}

            {connectionState.status === 'error' && (
              <>
                <div className={styles.statusHeader}>
                  <span aria-hidden="true">✕</span>
                  <span>Error en el puente ({connectionState.code})</span>
                </div>
                <p className={styles.statusMessage}>{connectionState.message}</p>
              </>
            )}
          </div>

          <p className={styles.footerNote}>
            Modo de solo lectura estricto · Cero telemetría · Cero recursos externos (CDN).
          </p>
        </section>
      </main>
    </div>
  );
}

export default App;
