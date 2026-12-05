import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';
import { BridgeClient } from './bridge/client';
import { BRIDGE_PROTOCOL_VERSION } from './bridge/protocol';
import { MockBridgeTransport } from './bridge/transport';

describe('App', () => {
  it('renders Spanish initial view with simulated environment badge and resolves ping on click', async () => {
    const user = userEvent.setup();
    const client = new BridgeClient(new MockBridgeTransport());

    render(<App client={client} />);

    expect(screen.getByText('Modo simulado (navegador)')).toBeInTheDocument();
    expect(screen.getByText('Sin verificar todavía')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /probar conexión con el host/i }));

    expect(await screen.findByText('Conexión verificada (host.pong)')).toBeInTheDocument();
    expect(screen.getByText('Browser Mock Transport')).toBeInTheDocument();

    client.dispose();
  });

  it('supports keyboard activation and displays structured host errors safely', async () => {
    const user = userEvent.setup();
    const client = new BridgeClient(
      new MockBridgeTransport((request) => ({
        protocolVersion: BRIDGE_PROTOCOL_VERSION,
        id: request.id,
        kind: 'response',
        type: 'host.error',
        error: {
          code: 'UNKNOWN_COMMAND',
          message: 'El comando solicitado no está soportado.',
        },
      })),
    );

    render(<App client={client} />);

    await user.tab();
    const button = screen.getByRole('button', { name: /probar conexión con el host/i });
    expect(button).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(await screen.findByText('Error en el puente (UNKNOWN_COMMAND)')).toBeInTheDocument();
    expect(screen.getByText('El comando solicitado no está soportado.')).toBeInTheDocument();

    client.dispose();
  });
});
