import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { BridgeClient } from './bridge/client';
import { MockBridgeTransport } from './bridge/transport';
import { THEME_STORAGE_KEY } from './themes/registry';
import * as elkWorkerClient from './visualizations/er/elkWorkerClient';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('App', () => {
  it('renders zero-friction empty state with recents and opens ventas.sqlite into ER view', async () => {
    const user = userEvent.setup();
    const client = new BridgeClient(new MockBridgeTransport());

    render(<App client={client} />);

    expect(screen.getByText('Explorá un esquema SQL en segundos')).toBeInTheDocument();
    expect(screen.queryByTestId('view-control-capsule')).not.toBeInTheDocument();
    expect(await screen.findByText('ventas.sqlite')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^ventas\.sqlite/i }));

    expect(await screen.findByTestId('er-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('view-control-capsule')).toBeInTheDocument();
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

  it('switches across all five themes via ThemePicker, updating data-theme and localStorage without bridge calls', async () => {
    const user = userEvent.setup();
    const transport = new MockBridgeTransport();
    const postMessageSpy = vi.spyOn(transport, 'postMessage');
    const client = new BridgeClient(transport);

    render(<App client={client} />);
    await screen.findByText('ventas.sqlite');

    const bridgeCallsAfterMount = postMessageSpy.mock.calls.length;

    const themes = [
      { id: 'dark', label: 'Oscuro' },
      { id: 'blueprint', label: 'Plano técnico' },
      { id: 'high-contrast', label: 'Alto contraste' },
      { id: 'colorblind', label: 'Daltonismo' },
      { id: 'light', label: 'Claro' },
    ] as const;

    for (const option of themes) {
      await user.click(screen.getByRole('button', { name: /^Tema:/i }));
      await user.click(screen.getByRole('menuitemradio', { name: new RegExp(option.label, 'i') }));

      expect(document.documentElement.dataset.theme).toBe(option.id);
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(option.id);
    }

    expect(postMessageSpy).toHaveBeenCalledTimes(bridgeCallsAfterMount);
    client.dispose();
  });

  it('switches ER detail levels via ViewControlCapsule clicks and 1/2/3 shortcuts without extra bridge calls', async () => {
    const user = userEvent.setup();
    const transport = new MockBridgeTransport();
    const postMessageSpy = vi.spyOn(transport, 'postMessage');
    const client = new BridgeClient(transport);

    render(<App client={client} />);
    await user.click(await screen.findByRole('button', { name: /^ventas\.sqlite/i }));
    await screen.findByTestId('er-canvas');

    const pedidosNode = () =>
      document.querySelector('[data-object-id="main.pedidos"]') as HTMLElement;
    const sinClavesNode = () =>
      document.querySelector('[data-object-id="main.sin_claves"]') as HTMLElement;

    // Wait for recents refresh triggered by opening ventas.sqlite to settle.
    await waitFor(() => {
      expect(pedidosNode()).not.toBeNull();
    });
    const bridgeCallsAfterOpen = postMessageSpy.mock.calls.length;

    // Hover an FK column, switch to Nombres, then back to Todo -> stale hover highlight must be cleared.
    const fkRow = pedidosNode().querySelector('[data-column-name="direccion_envio_id"]') as HTMLElement;
    fireEvent.mouseEnter(fkRow);
    await waitFor(() => {
      expect(fkRow).toHaveAttribute('data-highlighted', 'true');
    });

    const capsule = screen.getByTestId('view-control-capsule');
    const namesBtn = within(capsule).getByRole('button', { name: 'Nombres' });
    const keysBtn = within(capsule).getByRole('button', { name: 'Claves' });
    const allBtn = within(capsule).getByRole('button', { name: 'Todo' });

    await user.click(namesBtn);
    await waitFor(() => {
      expect(namesBtn).toHaveAttribute('aria-pressed', 'true');
      expect(pedidosNode().querySelectorAll('[data-column-name]')).toHaveLength(0);
    });
    await user.click(allBtn);
    await waitFor(() => {
      const restoredFkRow = pedidosNode().querySelector(
        '[data-column-name="direccion_envio_id"]',
      ) as HTMLElement;
      expect(restoredFkRow).toHaveAttribute('data-highlighted', 'false');
    });

    // Select pedidos and verify selection is preserved across detail level and theme switches.
    fireEvent.click(pedidosNode());
    await waitFor(() => {
      expect(pedidosNode()).toHaveAttribute('data-selected', 'true');
    });

    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(pedidosNode().querySelectorAll('[data-column-name]').length).toBe(12);

    // Click Nombres
    await user.click(namesBtn);
    await waitFor(() => {
      expect(namesBtn).toHaveAttribute('aria-pressed', 'true');
      expect(pedidosNode().querySelectorAll('[data-column-name]')).toHaveLength(0);
    });
    expect(pedidosNode()).toHaveAttribute('data-selected', 'true');

    // Click Claves
    await user.click(keysBtn);
    await waitFor(() => {
      expect(keysBtn).toHaveAttribute('aria-pressed', 'true');
      expect(pedidosNode().querySelectorAll('[data-column-name]')).toHaveLength(6);
    });
    expect(within(pedidosNode()).queryByText('fecha_emision')).not.toBeInTheDocument();
    expect(within(sinClavesNode()).getByText('Sin claves definidas')).toBeInTheDocument();
    expect(pedidosNode()).toHaveAttribute('data-selected', 'true');

    // Click Todo
    await user.click(allBtn);
    await waitFor(() => {
      expect(allBtn).toHaveAttribute('aria-pressed', 'true');
      expect(pedidosNode().querySelectorAll('[data-column-name]')).toHaveLength(12);
    });

    // Keyboard shortcuts: 1 -> Nombres, 2 -> Claves, 3 -> Todo
    await user.keyboard('1');
    await waitFor(() => {
      expect(namesBtn).toHaveAttribute('aria-pressed', 'true');
      expect(pedidosNode().querySelectorAll('[data-column-name]')).toHaveLength(0);
    });

    await user.keyboard('2');
    await waitFor(() => {
      expect(keysBtn).toHaveAttribute('aria-pressed', 'true');
      expect(pedidosNode().querySelectorAll('[data-column-name]')).toHaveLength(6);
    });

    // Ctrl+1 must NOT change detail level
    await user.keyboard('{Control>}1{/Control}');
    expect(keysBtn).toHaveAttribute('aria-pressed', 'true');

    await user.keyboard('3');
    await waitFor(() => {
      expect(allBtn).toHaveAttribute('aria-pressed', 'true');
      expect(pedidosNode().querySelectorAll('[data-column-name]')).toHaveLength(12);
    });

    // Shortcuts must be ignored while focused inside an input element
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    await user.keyboard('1');
    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    input.remove();

    // Switching to blueprint theme renders dual grid without extra bridge calls
    await user.click(screen.getByRole('button', { name: /^Tema:/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /Plano técnico/i }));
    expect(document.querySelectorAll('[data-testid="rf__background"]')).toHaveLength(2);
    expect(pedidosNode()).toHaveAttribute('data-selected', 'true');

    expect(postMessageSpy).toHaveBeenCalledTimes(bridgeCallsAfterOpen);
    client.dispose();
  });

  it('switches between ER and Constellation via capsule and M shortcut, preserving selectedObjectId and detail levels with 0 bridge calls', async () => {
    const user = userEvent.setup();
    const transport = new MockBridgeTransport();
    const postMessageSpy = vi.spyOn(transport, 'postMessage');
    const client = new BridgeClient(transport);

    render(<App client={client} />);
    await user.click(await screen.findByRole('button', { name: /^ventas\.sqlite/i }));
    await screen.findByTestId('er-canvas');

    const erPedidosNode = document.querySelector('[data-object-id="main.pedidos"]') as HTMLElement;
    fireEvent.click(erPedidosNode);
    await waitFor(() => {
      expect(erPedidosNode).toHaveAttribute('data-selected', 'true');
    });

    const bridgeCallsAfterOpen = postMessageSpy.mock.calls.length;

    // Click Constelación in capsule: switches cleanly with selectedObjectId preserved and preview card visible in 'all'.
    const capsule = screen.getByTestId('view-control-capsule');
    await user.click(within(capsule).getByRole('button', { name: 'Constelación' }));

    expect(await screen.findByTestId('constellation-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('constellation-telemetry')).toHaveTextContent(
      '6 tablas · 1 vista · 7 rel.',
    );
    expect(within(capsule).getByRole('button', { name: 'Constelación' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      document.querySelector('[data-testid="constellation-node"][data-object-id="main.pedidos"]'),
    ).toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('constellation-preview-card')).toHaveAttribute(
      'data-object-id',
      'main.pedidos',
    );
    expect(document.querySelectorAll('[data-testid="constellation-halo"]').length).toBeGreaterThanOrEqual(
      3,
    );

    // Switch detail levels inside Constellation: Claves (2) shows key pills & hides preview card; Nombres (1) hides pills.
    await user.keyboard('2');
    await waitFor(() => {
      expect(screen.queryByTestId('constellation-preview-card')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('constellation-key-pill').length).toBe(7);
    });

    await user.keyboard('1');
    await waitFor(() => {
      expect(screen.queryByTestId('constellation-key-pill')).not.toBeInTheDocument();
    });

    // Switch theme to blueprint inside Constellation -> stacked dual grid, selection preserved.
    await user.click(screen.getByRole('button', { name: /^Tema:/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /Plano técnico/i }));
    expect(document.querySelectorAll('[data-testid="rf__background"]')).toHaveLength(2);
    expect(
      document.querySelector('[data-testid="constellation-node"][data-object-id="main.pedidos"]'),
    ).toHaveAttribute('data-selected', 'true');

    // M shortcut cycles back to ER and then again to Constellation, preserving selectedObjectId.
    await user.keyboard('M');
    expect(await screen.findByTestId('er-canvas')).toBeInTheDocument();
    expect(within(capsule).getByRole('button', { name: 'ER' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(document.querySelector('[data-object-id="main.pedidos"]')).toHaveAttribute(
      'data-selected',
      'true',
    );

    await user.keyboard('m');
    expect(await screen.findByTestId('constellation-canvas')).toBeInTheDocument();
    expect(
      document.querySelector('[data-testid="constellation-node"][data-object-id="main.pedidos"]'),
    ).toHaveAttribute('data-selected', 'true');

    expect(postMessageSpy).toHaveBeenCalledTimes(bridgeCallsAfterOpen);
    client.dispose();
  });

  it('ignores 1/2/3/M and Escape canvas shortcuts while ThemePicker, warnings dialog, or ErrorOverlay is open', async () => {
    const user = userEvent.setup();
    const client = new BridgeClient(new MockBridgeTransport());
    render(<App client={client} />);

    await user.click(await screen.findByRole('button', { name: /^ventas\.sqlite/i }));
    await screen.findByTestId('er-canvas');

    const pedidosNode = () =>
      document.querySelector('[data-object-id="main.pedidos"]') as HTMLElement;
    fireEvent.click(pedidosNode());
    await waitFor(() => {
      expect(pedidosNode()).toHaveAttribute('data-selected', 'true');
    });

    const capsule = screen.getByTestId('view-control-capsule');
    const allBtn = within(capsule).getByRole('button', { name: 'Todo' });
    const erBtn = within(capsule).getByRole('button', { name: 'ER' });

    // Open ThemePicker menu: 1/2/3/M must NOT fire; Escape closes menu without deselecting node.
    await user.click(screen.getByRole('button', { name: /^Tema:/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.keyboard('1');
    await user.keyboard('2');
    await user.keyboard('m');
    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(erBtn).toHaveAttribute('aria-pressed', 'true');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(pedidosNode()).toHaveAttribute('data-selected', 'true');

    // Open warnings popover (role="dialog"): 1/2/M must NOT fire.
    await user.click(screen.getByRole('button', { name: /ver 1 advertencia/i }));
    expect(screen.getByRole('dialog', { name: 'Advertencias de lectura' })).toBeInTheDocument();

    await user.keyboard('1');
    await user.keyboard('m');
    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(erBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Cerrar advertencias' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Trigger ErrorOverlay (role="alert") while schema stays loaded: 1/M/Escape must NOT mutate canvas.
    const corruptFile = new File(['bad'], 'corrupto.sqlite', { type: 'application/octet-stream' });
    fireEvent.drop(window, {
      dataTransfer: { types: ['Files'], files: [corruptFile] },
    });
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.keyboard('1');
    await user.keyboard('m');
    await user.keyboard('{Escape}');
    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(erBtn).toHaveAttribute('aria-pressed', 'true');
    expect(pedidosNode()).toHaveAttribute('data-selected', 'true');

    client.dispose();
  });

  it('passes expanded node dimensions to ELK when switching all -> names -> all after expanding a table', async () => {
    const user = userEvent.setup();
    const layoutSpy = vi.spyOn(elkWorkerClient, 'computeErLayout');
    const client = new BridgeClient(new MockBridgeTransport());

    render(<App client={client} />);
    await user.click(await screen.findByRole('button', { name: /^ventas\.sqlite/i }));
    await screen.findByTestId('er-canvas');

    const pedidosNode = () =>
      document.querySelector('[data-object-id="main.pedidos"]') as HTMLElement;
    await waitFor(() => {
      expect(pedidosNode()).not.toBeNull();
    });

    const initialCall = layoutSpy.mock.calls.at(-1);
    const initialPedidosHeight = initialCall?.[0].find((n) => n.id === 'main.pedidos')?.height ?? 0;

    // Expand pedidos (>12 columns) without triggering an immediate full re-layout.
    const callsBeforeExpand = layoutSpy.mock.calls.length;
    await user.click(within(pedidosNode()).getByRole('button', { name: /\+ 2 columnas más/i }));
    expect(layoutSpy.mock.calls.length).toBe(callsBeforeExpand);

    // Switch all -> names -> all; ELK must use the expanded height for pedidos.
    await user.keyboard('1');
    await user.keyboard('3');

    await waitFor(() => {
      const latestCall = layoutSpy.mock.calls.at(-1);
      const latestPedidosHeight = latestCall?.[0].find((n) => n.id === 'main.pedidos')?.height ?? 0;
      expect(latestPedidosHeight).toBeGreaterThan(initialPedidosHeight);
    });

    client.dispose();
  });
});
