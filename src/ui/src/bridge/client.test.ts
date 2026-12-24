import { afterEach, describe, expect, it, vi } from 'vitest';
import { BridgeClient, BridgeClientError } from './client';
import { MOCK_PATHS } from './mockFixtures';
import { BRIDGE_PROTOCOL_VERSION, isPongPayload, type BridgeEnvelope } from './protocol';
import { MockBridgeTransport, WebView2BridgeTransport } from './transport';

describe('BridgeClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('completes a host.ping -> host.pong round trip using MockBridgeTransport', async () => {
    const client = new BridgeClient(new MockBridgeTransport());

    const result = await client.ping('hola');

    expect(result.pong.protocolVersion).toBe(BRIDGE_PROTOCOL_VERSION);
    expect(result.pong.echo).toBe('hola');
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);

    client.dispose();
  });

  it('lists and removes recents and opens sqlite fixtures via MockBridgeTransport', async () => {
    const client = new BridgeClient(new MockBridgeTransport());

    const recentsBefore = await client.listRecents();
    expect(recentsBefore.length).toBeGreaterThanOrEqual(4);

    const pick = await client.pickAndOpenSqlite();
    expect(pick.cancelled).toBe(false);
    if (!pick.cancelled) {
      expect(pick.data.schema.name).toBe('ventas.sqlite');
    }

    const opened = await client.openSqlitePath(MOCK_PATHS.benchmark100);
    expect(opened.schema.objects).toHaveLength(110);

    const removed = await client.removeRecent('mock-xss');
    expect(removed).toBe(true);

    const recentsAfter = await client.listRecents();
    expect(recentsAfter.some((item) => item.id === 'mock-xss')).toBe(false);

    client.dispose();
  });

  it('handles sqlite.cancelled response from pickAndOpenSqlite', async () => {
    const transport = new MockBridgeTransport((request) => ({
      protocolVersion: BRIDGE_PROTOCOL_VERSION,
      id: request.id,
      kind: 'response',
      type: 'sqlite.cancelled',
      payload: { cancelled: true },
    }));
    const client = new BridgeClient(transport);

    const outcome = await client.pickAndOpenSqlite();
    expect(outcome).toEqual({ cancelled: true });

    client.dispose();
  });

  it('propagates INVALID_DATABASE_FILE for corrupt mock database', async () => {
    const client = new BridgeClient(new MockBridgeTransport());

    await expect(client.openSqlitePath(MOCK_PATHS.corrupto)).rejects.toMatchObject({
      name: 'BridgeClientError',
      code: 'INVALID_DATABASE_FILE',
    });

    client.dispose();
  });

  it('rejects unsupported dropped file extensions', async () => {
    const client = new BridgeClient(new MockBridgeTransport());
    const badFile = new File(['hello'], 'notas.txt', { type: 'text/plain' });

    await expect(client.openDroppedSqlite(badFile)).rejects.toMatchObject({
      name: 'BridgeClientError',
      code: 'UNSUPPORTED_FILE_TYPE',
    });

    client.dispose();
  });

  it('throws BridgeClientError when the host returns host.error', async () => {
    const transport = new MockBridgeTransport((request) => ({
      protocolVersion: BRIDGE_PROTOCOL_VERSION,
      id: request.id,
      kind: 'response',
      type: 'host.error',
      error: {
        code: 'UNKNOWN_COMMAND',
        message: 'Comando no permitido.',
      },
    }));
    const client = new BridgeClient(transport);

    await expect(
      client.request('unknown.command', {}, isPongPayload),
    ).rejects.toMatchObject({
      name: 'BridgeClientError',
      code: 'UNKNOWN_COMMAND',
      message: 'Comando no permitido.',
    });

    client.dispose();
  });

  it('rejects with REQUEST_TIMEOUT when no response arrives in time', async () => {
    vi.useFakeTimers();

    const silentTransport = {
      mode: 'mock' as const,
      postMessage: vi.fn(),
      subscribe: vi.fn(() => () => undefined),
    };
    const client = new BridgeClient(silentTransport);

    const promise = client.request('host.ping', {}, isPongPayload, 250);
    const assertion = expect(promise).rejects.toMatchObject({
      code: 'REQUEST_TIMEOUT',
    });

    await vi.advanceTimersByTimeAsync(250);
    await assertion;

    client.dispose();
  });

  it('rejects when response payload does not match expected shape', async () => {
    const transport = new MockBridgeTransport((request) => ({
      protocolVersion: BRIDGE_PROTOCOL_VERSION,
      id: request.id,
      kind: 'response',
      type: 'host.pong',
      payload: { unexpected: true },
    }));
    const client = new BridgeClient(transport);

    await expect(client.ping()).rejects.toThrowError(BridgeClientError);
    await expect(client.ping()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE_PAYLOAD',
    });

    client.dispose();
  });

  it('rejects pending and subsequent requests after dispose', async () => {
    const silentTransport = {
      mode: 'mock' as const,
      postMessage: vi.fn(),
      subscribe: vi.fn(() => () => undefined),
    };
    const client = new BridgeClient(silentTransport);

    const pending = client.request('host.ping', {}, isPongPayload, 5000);
    client.dispose();

    await expect(pending).rejects.toMatchObject({ code: 'CLIENT_DISPOSED' });
    await expect(client.ping()).rejects.toMatchObject({ code: 'CLIENT_DISPOSED' });
  });
});

describe('WebView2BridgeTransport', () => {
  it('posts envelopes and receives responses from chrome.webview', async () => {
    let listener: ((event: MessageEvent<unknown>) => void) | null = null;
    const postMessage = vi.fn((message: unknown) => {
      const request = message as BridgeEnvelope;
      const response: BridgeEnvelope = {
        protocolVersion: BRIDGE_PROTOCOL_VERSION,
        id: request.id,
        kind: 'response',
        type: 'host.pong',
        payload: {
          message: 'OK',
          protocolVersion: '1.0',
          hostVersion: '0.2.0',
          runtime: '.NET 10',
          serverTimestampUtc: '2026-12-24T00:00:00Z',
        },
      };
      queueMicrotask(() => {
        listener?.({ data: response } as MessageEvent<unknown>);
      });
    });

    const postMessageWithAdditionalObjects = vi.fn((message: unknown, files: unknown[]) => {
      expect(files).toHaveLength(1);
      const request = message as BridgeEnvelope;
      const response: BridgeEnvelope = {
        protocolVersion: BRIDGE_PROTOCOL_VERSION,
        id: request.id,
        kind: 'response',
        type: 'sqlite.opened',
        payload: {
          schema: {
            name: 'drop.sqlite',
            engine: 'sqlite',
            sourceLabel: 'C:\\data\\drop.sqlite',
            loadedAtUtc: '2026-12-24T00:00:00Z',
            objects: [],
            warnings: [],
          },
        },
      };
      queueMicrotask(() => {
        listener?.({ data: response } as MessageEvent<unknown>);
      });
    });

    const transport = new WebView2BridgeTransport({
      postMessage,
      postMessageWithAdditionalObjects,
      addEventListener: (_type, cb) => {
        listener = cb;
      },
      removeEventListener: () => {
        listener = null;
      },
    });

    const client = new BridgeClient(transport);
    const result = await client.ping();
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(result.pong.runtime).toBe('.NET 10');

    const dropped = new File(['sqlite'], 'drop.sqlite');
    const opened = await client.openDroppedSqlite(dropped);
    expect(postMessageWithAdditionalObjects).toHaveBeenCalledTimes(1);
    expect(opened.schema.name).toBe('drop.sqlite');

    client.dispose();
  });
});
