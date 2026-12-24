import {
  BRIDGE_PROTOCOL_VERSION,
  isPongPayload,
  isRecentsListedPayload,
  isRecentsRemovedPayload,
  isSqliteCancelledPayload,
  isSqliteOpenedPayload,
  type BridgeEnvelope,
  type OpenSqlitePathPayload,
  type PingPayload,
  type PingResult,
  type RecentConnectionEntry,
  type RemoveRecentPayload,
  type SqliteOpenedPayload,
} from './protocol';
import type { BridgeEnvironmentMode, BridgeTransport } from './transport';

export class BridgeClientError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BridgeClientError';
    this.code = code;
  }
}

export type PickAndOpenResult =
  | { cancelled: true }
  | { cancelled: false; data: SqliteOpenedPayload };

interface PendingRequest {
  resolve: (envelope: BridgeEnvelope) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class BridgeClient {
  private readonly transport: BridgeTransport;
  private readonly pending = new Map<string, PendingRequest>();
  private readonly unsubscribe: () => void;
  private disposed = false;

  constructor(transport: BridgeTransport) {
    this.transport = transport;
    this.unsubscribe = transport.subscribe((envelope) => {
      this.handleIncomingMessage(envelope);
    });
  }

  get environmentMode(): BridgeEnvironmentMode {
    return this.transport.mode;
  }

  async request<TRequest, TResponse>(
    type: string,
    payload: TRequest,
    validatePayload: (value: unknown) => value is TResponse,
    timeoutMs = 5000,
    files?: File[],
  ): Promise<TResponse> {
    const response = await this.sendEnvelope(type, payload, timeoutMs, files);

    if (!validatePayload(response.payload)) {
      throw new BridgeClientError(
        'INVALID_RESPONSE_PAYLOAD',
        'La respuesta recibida del host no coincide con el formato esperado.',
      );
    }

    return response.payload;
  }

  async ping(note?: string): Promise<PingResult> {
    const startedAt = performance.now();
    const payload: PingPayload = {
      clientTimestampUtc: new Date().toISOString(),
      note,
    };

    const pong = await this.request('host.ping', payload, isPongPayload);
    const latencyMs = Math.max(0, Math.round((performance.now() - startedAt) * 100) / 100);

    return { pong, latencyMs };
  }

  async pickAndOpenSqlite(timeoutMs = 120_000): Promise<PickAndOpenResult> {
    const response = await this.sendEnvelope('sqlite.pickAndOpen', {}, timeoutMs);

    if (response.type === 'sqlite.cancelled' && isSqliteCancelledPayload(response.payload)) {
      return { cancelled: true };
    }

    if (response.type === 'sqlite.opened' && isSqliteOpenedPayload(response.payload)) {
      return { cancelled: false, data: response.payload };
    }

    throw new BridgeClientError(
      'INVALID_RESPONSE_PAYLOAD',
      'La respuesta recibida del host al abrir el archivo no coincide con el formato esperado.',
    );
  }

  async openSqlitePath(path: string, timeoutMs = 30_000): Promise<SqliteOpenedPayload> {
    const payload: OpenSqlitePathPayload = { path };
    return this.request('sqlite.openPath', payload, isSqliteOpenedPayload, timeoutMs);
  }

  async openDroppedSqlite(file: File, timeoutMs = 30_000): Promise<SqliteOpenedPayload> {
    return this.request('sqlite.openDropped', {}, isSqliteOpenedPayload, timeoutMs, [file]);
  }

  async listRecents(): Promise<RecentConnectionEntry[]> {
    const payload = await this.request('recents.list', {}, isRecentsListedPayload);
    return payload.items;
  }

  async removeRecent(id: string): Promise<boolean> {
    const payload: RemoveRecentPayload = { id };
    const response = await this.request('recents.remove', payload, isRecentsRemovedPayload);
    return response.removed;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.unsubscribe();

    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(
        new BridgeClientError('CLIENT_DISPOSED', 'La conexión con el puente fue cerrada.'),
      );
      this.pending.delete(id);
    }
  }

  private async sendEnvelope<TRequest>(
    type: string,
    payload: TRequest,
    timeoutMs: number,
    files?: File[],
  ): Promise<BridgeEnvelope> {
    if (this.disposed) {
      throw new BridgeClientError(
        'CLIENT_DISPOSED',
        'El cliente del puente ya fue cerrado.',
      );
    }

    const id = createCorrelationId();
    const envelope: BridgeEnvelope<TRequest> = {
      protocolVersion: BRIDGE_PROTOCOL_VERSION,
      id,
      kind: 'request',
      type,
      payload,
    };

    const response = await new Promise<BridgeEnvelope>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new BridgeClientError(
            'REQUEST_TIMEOUT',
            'El host no respondió dentro del tiempo esperado.',
          ),
        );
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });

      try {
        if (files && files.length > 0 && typeof this.transport.postMessageWithFiles === 'function') {
          this.transport.postMessageWithFiles(envelope, files);
        } else {
          this.transport.postMessage(envelope);
        }
      } catch {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(
          new BridgeClientError(
            'TRANSPORT_ERROR',
            'No se pudo enviar el mensaje hacia el host.',
          ),
        );
      }
    });

    if (response.type === 'host.error' || response.error) {
      throw new BridgeClientError(
        response.error?.code ?? 'HOST_ERROR',
        response.error?.message ?? 'El host devolvió un error inesperado.',
      );
    }

    return response;
  }

  private handleIncomingMessage(envelope: BridgeEnvelope): void {
    if (envelope.kind !== 'response' || !envelope.id) {
      return;
    }

    const entry = this.pending.get(envelope.id);
    if (!entry) {
      return;
    }

    clearTimeout(entry.timer);
    this.pending.delete(envelope.id);

    if (envelope.protocolVersion !== BRIDGE_PROTOCOL_VERSION) {
      entry.reject(
        new BridgeClientError(
          'UNSUPPORTED_PROTOCOL_VERSION',
          'La versión del protocolo de respuesta no es compatible.',
        ),
      );
      return;
    }

    entry.resolve(envelope);
  }
}

function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
