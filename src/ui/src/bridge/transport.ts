import {
  createBenchmark100FixtureSchema,
  createInitialMockRecents,
  createVentasFixtureSchema,
  createXssFixtureSchema,
  MOCK_PATHS,
} from './mockFixtures';
import {
  BRIDGE_PROTOCOL_VERSION,
  isBridgeEnvelope,
  type BridgeEnvelope,
  type DatabaseSchema,
  type OpenSqlitePathPayload,
  type PingPayload,
  type PongPayload,
  type RecentConnectionEntry,
  type RemoveRecentPayload,
  type SqliteOpenedPayload,
} from './protocol';

export type BridgeEnvironmentMode = 'webview2' | 'mock';

export type BridgeMessageListener = (envelope: BridgeEnvelope) => void;

export interface BridgeTransport {
  readonly mode: BridgeEnvironmentMode;
  postMessage(envelope: BridgeEnvelope): void;
  postMessageWithFiles?(envelope: BridgeEnvelope, files: File[]): void;
  subscribe(listener: BridgeMessageListener): () => void;
}

interface WebView2HostBridge {
  postMessage(message: unknown): void;
  postMessageWithAdditionalObjects?(message: unknown, additionalObjects: unknown[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
}

declare global {
  interface Window {
    chrome?: {
      webview?: WebView2HostBridge;
    };
  }
}

export function hasWebView2Host(): boolean {
  return typeof window !== 'undefined' && typeof window.chrome?.webview?.postMessage === 'function';
}

export class WebView2BridgeTransport implements BridgeTransport {
  readonly mode: BridgeEnvironmentMode = 'webview2';
  private readonly webview: WebView2HostBridge;

  constructor(webview?: WebView2HostBridge) {
    const resolved = webview ?? window.chrome?.webview;
    if (!resolved) {
      throw new Error('WebView2 bridge is not available in this browser environment.');
    }

    this.webview = resolved;
  }

  postMessage(envelope: BridgeEnvelope): void {
    this.webview.postMessage(envelope);
  }

  postMessageWithFiles(envelope: BridgeEnvelope, files: File[]): void {
    if (typeof this.webview.postMessageWithAdditionalObjects === 'function') {
      this.webview.postMessageWithAdditionalObjects(envelope, files);
      return;
    }

    this.webview.postMessage(envelope);
  }

  subscribe(listener: BridgeMessageListener): () => void {
    const handler = (event: MessageEvent<unknown>) => {
      const parsed = typeof event.data === 'string' ? safeJsonParse(event.data) : event.data;
      if (isBridgeEnvelope(parsed)) {
        listener(parsed);
      }
    };

    this.webview.addEventListener('message', handler);
    return () => {
      this.webview.removeEventListener('message', handler);
    };
  }
}

export type MockRequestResponder = (
  request: BridgeEnvelope,
  files?: File[],
) => BridgeEnvelope;

const ALLOWED_DROPPED_EXTENSIONS = ['.sqlite', '.db', '.sqlite3', '.db3'];

export class MockBridgeTransport implements BridgeTransport {
  readonly mode: BridgeEnvironmentMode = 'mock';
  private readonly listeners = new Set<BridgeMessageListener>();
  private readonly responder: MockRequestResponder;

  constructor(responder?: MockRequestResponder) {
    this.responder = responder ?? createDefaultMockResponder();
  }

  postMessage(envelope: BridgeEnvelope): void {
    this.dispatch(envelope);
  }

  postMessageWithFiles(envelope: BridgeEnvelope, files: File[]): void {
    this.dispatch(envelope, files);
  }

  subscribe(listener: BridgeMessageListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private dispatch(envelope: BridgeEnvelope, files?: File[]): void {
    const serialized = JSON.stringify(envelope);
    const decoded: unknown = JSON.parse(serialized);
    if (!isBridgeEnvelope(decoded)) {
      return;
    }

    const response = this.responder(decoded, files);
    queueMicrotask(() => {
      for (const listener of this.listeners) {
        listener(response);
      }
    });
  }
}

export function createDefaultBridgeTransport(): BridgeTransport {
  return hasWebView2Host() ? new WebView2BridgeTransport() : new MockBridgeTransport();
}

function createDefaultMockResponder(): MockRequestResponder {
  const recents: RecentConnectionEntry[] = createInitialMockRecents();

  const recordRecent = (targetPath: string, displayName: string): RecentConnectionEntry => {
    const existingIndex = recents.findIndex(
      (item) => item.targetPath.toLowerCase() === targetPath.toLowerCase(),
    );
    const entry: RecentConnectionEntry = {
      id: existingIndex >= 0 ? recents[existingIndex]!.id : `mock-${Date.now()}`,
      displayName,
      engine: 'sqlite',
      targetPath,
      lastOpenedUtc: new Date().toISOString(),
      existsOnDisk: true,
    };

    if (existingIndex >= 0) {
      recents.splice(existingIndex, 1);
    }

    recents.unshift(entry);
    if (recents.length > 10) {
      recents.length = 10;
    }

    return entry;
  };

  const resolveFixtureByPath = (path: string): DatabaseSchema | null => {
    const normalized = path.toLowerCase();
    if (normalized.includes('benchmark_100')) {
      return createBenchmark100FixtureSchema();
    }

    if (normalized.includes('seguridad_xss')) {
      return createXssFixtureSchema();
    }

    if (normalized.includes('corrupto')) {
      return null;
    }

    return createVentasFixtureSchema();
  };

  const ok = (request: BridgeEnvelope, type: string, payload: unknown): BridgeEnvelope => ({
    protocolVersion: BRIDGE_PROTOCOL_VERSION,
    id: request.id,
    kind: 'response',
    type,
    payload,
  });

  const fail = (request: BridgeEnvelope, code: string, message: string): BridgeEnvelope => ({
    protocolVersion: BRIDGE_PROTOCOL_VERSION,
    id: request.id,
    kind: 'response',
    type: 'host.error',
    error: { code, message },
  });

  return (request: BridgeEnvelope, files?: File[]): BridgeEnvelope => {
    if (request.type === 'host.ping') {
      const pingPayload = (request.payload ?? {}) as PingPayload;
      const payload: PongPayload = {
        message: 'Respuesta simulada del puente en navegador.',
        protocolVersion: BRIDGE_PROTOCOL_VERSION,
        hostVersion: '0.2.0-mock',
        runtime: 'Browser Mock Transport',
        serverTimestampUtc: new Date().toISOString(),
        echo: pingPayload.note?.trim() || undefined,
      };

      return ok(request, 'host.pong', payload);
    }

    if (request.type === 'recents.list') {
      return ok(request, 'recents.listed', { items: [...recents] });
    }

    if (request.type === 'recents.remove') {
      const payload = (request.payload ?? {}) as Partial<RemoveRecentPayload>;
      if (!payload.id) {
        return fail(request, 'INVALID_PAYLOAD', 'El identificador de la conexión reciente no puede estar vacío.');
      }

      const index = recents.findIndex((item) => item.id === payload.id);
      const removed = index >= 0;
      if (removed) {
        recents.splice(index, 1);
      }

      return ok(request, 'recents.removed', { id: payload.id, removed });
    }

    if (request.type === 'sqlite.pickAndOpen') {
      const schema = createVentasFixtureSchema();
      const recentEntry = recordRecent(MOCK_PATHS.ventas, schema.name);
      const result: SqliteOpenedPayload = { schema, recentEntry };
      return ok(request, 'sqlite.opened', result);
    }

    if (request.type === 'sqlite.openPath') {
      const payload = (request.payload ?? {}) as Partial<OpenSqlitePathPayload>;
      if (!payload.path || !payload.path.trim()) {
        return fail(request, 'INVALID_PAYLOAD', 'No se indicó ninguna ruta de archivo SQLite.');
      }

      const schema = resolveFixtureByPath(payload.path);
      if (!schema) {
        return fail(
          request,
          'INVALID_DATABASE_FILE',
          'No se pudo abrir el archivo porque está dañado o no es una base SQLite válida. Verificá la ruta o elegí otro archivo.',
        );
      }

      const recentEntry = recordRecent(payload.path, schema.name);
      const result: SqliteOpenedPayload = { schema, recentEntry };
      return ok(request, 'sqlite.opened', result);
    }

    if (request.type === 'sqlite.openDropped') {
      const dropped = files?.[0];
      if (!dropped) {
        return fail(
          request,
          'NO_DROPPED_FILE',
          'No se recibió ningún archivo local válido al arrastrar y soltar.',
        );
      }

      const lowerName = dropped.name.toLowerCase();
      if (!ALLOWED_DROPPED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
        return fail(
          request,
          'UNSUPPORTED_FILE_TYPE',
          'Solo se admiten archivos SQLite (.sqlite, .db, .sqlite3 o .db3) al arrastrar y soltar.',
        );
      }

      const schema = resolveFixtureByPath(dropped.name);
      if (!schema) {
        return fail(
          request,
          'INVALID_DATABASE_FILE',
          'No se pudo abrir el archivo porque está dañado o no es una base SQLite válida. Verificá la ruta o elegí otro archivo.',
        );
      }

      const recentEntry = recordRecent(`C:\\fixtures\\${dropped.name}`, dropped.name);
      const result: SqliteOpenedPayload = {
        schema: { ...schema, name: dropped.name },
        recentEntry,
      };
      return ok(request, 'sqlite.opened', result);
    }

    return fail(
      request,
      'UNKNOWN_COMMAND',
      'El comando solicitado no está soportado en el modo simulado.',
    );
  };
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
