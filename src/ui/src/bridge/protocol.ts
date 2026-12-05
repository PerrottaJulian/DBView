export const BRIDGE_PROTOCOL_VERSION = '1.0' as const;

export type BridgeMessageKind = 'request' | 'response' | 'event';

export interface BridgeError {
  code: string;
  message: string;
}

export interface BridgeEnvelope<TPayload = unknown> {
  protocolVersion: string;
  id: string;
  kind: BridgeMessageKind;
  type: string;
  payload?: TPayload;
  error?: BridgeError;
}

export interface PingPayload {
  clientTimestampUtc?: string;
  note?: string;
}

export interface PongPayload {
  message: string;
  protocolVersion: string;
  hostVersion: string;
  runtime: string;
  serverTimestampUtc: string;
  echo?: string;
}

export interface PingResult {
  pong: PongPayload;
  latencyMs: number;
}

export function isBridgeEnvelope(value: unknown): value is BridgeEnvelope {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.protocolVersion !== 'string' ||
    typeof candidate.id !== 'string' ||
    typeof candidate.type !== 'string'
  ) {
    return false;
  }

  if (
    candidate.kind !== 'request' &&
    candidate.kind !== 'response' &&
    candidate.kind !== 'event'
  ) {
    return false;
  }

  if (candidate.error !== undefined) {
    if (typeof candidate.error !== 'object' || candidate.error === null) {
      return false;
    }

    const err = candidate.error as Record<string, unknown>;
    if (typeof err.code !== 'string' || typeof err.message !== 'string') {
      return false;
    }
  }

  return true;
}

export function isPongPayload(value: unknown): value is PongPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.message === 'string' &&
    typeof candidate.protocolVersion === 'string' &&
    typeof candidate.hostVersion === 'string' &&
    typeof candidate.runtime === 'string' &&
    typeof candidate.serverTimestampUtc === 'string' &&
    (candidate.echo === undefined || typeof candidate.echo === 'string')
  );
}
