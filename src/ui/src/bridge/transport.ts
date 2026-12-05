import {
  BRIDGE_PROTOCOL_VERSION,
  isBridgeEnvelope,
  type BridgeEnvelope,
  type PingPayload,
  type PongPayload,
} from './protocol';

export type BridgeEnvironmentMode = 'webview2' | 'mock';

export type BridgeMessageListener = (envelope: BridgeEnvelope) => void;

export interface BridgeTransport {
  readonly mode: BridgeEnvironmentMode;
  postMessage(envelope: BridgeEnvelope): void;
  subscribe(listener: BridgeMessageListener): () => void;
}

interface WebView2HostBridge {
  postMessage(message: unknown): void;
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

export type MockRequestResponder = (request: BridgeEnvelope) => BridgeEnvelope;

export class MockBridgeTransport implements BridgeTransport {
  readonly mode: BridgeEnvironmentMode = 'mock';
  private readonly listeners = new Set<BridgeMessageListener>();
  private readonly responder: MockRequestResponder;

  constructor(responder: MockRequestResponder = defaultMockResponder) {
    this.responder = responder;
  }

  postMessage(envelope: BridgeEnvelope): void {
    const serialized = JSON.stringify(envelope);
    const decoded: unknown = JSON.parse(serialized);
    if (!isBridgeEnvelope(decoded)) {
      return;
    }

    const response = this.responder(decoded);
    queueMicrotask(() => {
      for (const listener of this.listeners) {
        listener(response);
      }
    });
  }

  subscribe(listener: BridgeMessageListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export function createDefaultBridgeTransport(): BridgeTransport {
  return hasWebView2Host() ? new WebView2BridgeTransport() : new MockBridgeTransport();
}

function defaultMockResponder(request: BridgeEnvelope): BridgeEnvelope {
  if (request.type === 'host.ping') {
    const pingPayload = (request.payload ?? {}) as PingPayload;
    const payload: PongPayload = {
      message: 'Respuesta simulada del puente en navegador.',
      protocolVersion: BRIDGE_PROTOCOL_VERSION,
      hostVersion: '0.1.0-mock',
      runtime: 'Browser Mock Transport',
      serverTimestampUtc: new Date().toISOString(),
      echo: pingPayload.note?.trim() || undefined,
    };

    return {
      protocolVersion: BRIDGE_PROTOCOL_VERSION,
      id: request.id,
      kind: 'response',
      type: 'host.pong',
      payload,
    };
  }

  return {
    protocolVersion: BRIDGE_PROTOCOL_VERSION,
    id: request.id,
    kind: 'response',
    type: 'host.error',
    error: {
      code: 'UNKNOWN_COMMAND',
      message: 'El comando solicitado no está soportado en el modo simulado.',
    },
  };
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
