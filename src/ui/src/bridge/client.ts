import {
  BRIDGE_PROTOCOL_VERSION,
  isPongPayload,
  type BridgeEnvelope,
  type PingPayload,
  type PingResult,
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
  ): Promise<TResponse> {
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
        this.transport.postMessage(envelope);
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
