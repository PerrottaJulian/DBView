import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';
import { BridgeClient } from './bridge/client';
import { MockBridgeTransport } from './bridge/transport';

describe('App', () => {
  it('renders zero-friction empty state with recents and opens ventas.sqlite into ER view', async () => {
    const user = userEvent.setup();
    const client = new BridgeClient(new MockBridgeTransport());

    render(<App client={client} />);

    expect(screen.getByText('Explorá un esquema SQL en segundos')).toBeInTheDocument();
    expect(await screen.findByText('ventas.sqlite')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^ventas\.sqlite/i }));

    expect(await screen.findByTestId('er-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('er-telemetry')).toHaveTextContent('6 tablas · 1 vista · 7 rel.');
    expect(screen.getByText('Solo lectura')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /1 advertencia/i })).toBeInTheDocument();

    client.dispose();
  });

  it('removes a recent connection entry without opening it', async () => {
    const user = userEvent.setup();
    const client = new BridgeClient(new MockBridgeTransport());

    render(<App client={client} />);

    const removeButton = await screen.findByRole('button', {
      name: /quitar seguridad_xss\.sqlite de recientes/i,
    });
    await user.click(removeButton);

    await waitFor(() => {
      expect(screen.queryByText('seguridad_xss.sqlite')).not.toBeInTheDocument();
    });

    client.dispose();
  });

  it('shows recoverable Spanish error card when opening a corrupt database', async () => {
    const user = userEvent.setup();
    const client = new BridgeClient(new MockBridgeTransport());

    render(<App client={client} />);

    await user.click(await screen.findByRole('button', { name: /^corrupto\.sqlite/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('No se pudo abrir la base de datos')).toBeInTheDocument();
    expect(screen.getByText(/INVALID_DATABASE_FILE/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Volver' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    client.dispose();
  });
});
