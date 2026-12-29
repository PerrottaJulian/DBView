import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  createVentasFixtureSchema,
  createXssFixtureSchema,
} from '../../bridge/mockFixtures';
import { buildConstellationLayout } from './constellationLayout';
import { ConstellationPreviewCard } from './ConstellationPreviewCard';

describe('ConstellationPreviewCard', () => {
  it('renders table metadata, relation stats, key columns, and neighbor chips with translate=no', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const pedidos = layout.nodeById.get('main.pedidos')!;

    render(
      <ConstellationPreviewCard
        node={pedidos}
        showSchemaPrefix={false}
        neighborNames={['clientes', 'direcciones', 'empleados', 'detalle_pedido']}
      />,
    );

    const card = screen.getByTestId('constellation-preview-card');
    expect(card).toHaveAttribute('data-object-id', 'main.pedidos');
    expect(screen.getByText('TABLA')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'pedidos' })).toHaveAttribute('translate', 'no');
    const clusterText = screen.getByText((_content, element) =>
      Boolean(element?.tagName === 'SPAN' && element.textContent === 'Núcleo: pedidos'),
    );
    expect(clusterText.querySelector('span[translate="no"]')).toHaveTextContent('pedidos');
    expect(screen.getByText('4 salientes · 1 entrante')).toBeInTheDocument();
    expect(screen.getByText('numero_comprobante')).toHaveAttribute('translate', 'no');
    expect(screen.getByText('clientes')).toHaveAttribute('translate', 'no');
    expect(screen.getByText('detalle_pedido')).toHaveAttribute('translate', 'no');
  });

  it('shows Spanish fallback for views and keyless tables without crashing', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const view = layout.nodeById.get('main.v_resumen_ventas')!;

    render(
      <ConstellationPreviewCard
        node={view}
        showSchemaPrefix={false}
        neighborNames={[]}
      />,
    );

    expect(screen.getByText('VISTA')).toBeInTheDocument();
    expect(screen.getByText('Sin claves definidas')).toBeInTheDocument();
    expect(screen.queryByText('Conexiones')).not.toBeInTheDocument();
  });

  it('protects schema cluster labels with translate=no', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const clientes = layout.nodeById.get('main.clientes')!;

    render(
      <ConstellationPreviewCard
        node={{
          ...clientes,
          clusterKind: 'schema',
          clusterLabel: 'sales',
        }}
        showSchemaPrefix
        neighborNames={[]}
      />,
    );

    expect(screen.getByText('sales')).toHaveAttribute('translate', 'no');
  });

  it('renders malicious SQL identifiers strictly as escaped literal text', () => {
    const layout = buildConstellationLayout(createXssFixtureSchema());
    const malicious = layout.nodes.find((item) => item.schemaObject.kind === 'table')!;

    render(
      <ConstellationPreviewCard
        node={malicious}
        showSchemaPrefix={false}
        neighborNames={['<svg onload="window.__xssTriggered=true">']}
      />,
    );

    expect(
      screen.getByText('<img src=x onerror="window.__xssTriggered=true">'),
    ).toBeInTheDocument();
    expect(screen.getByText('<svg onload="window.__xssTriggered=true">')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
    expect((window as unknown as { __xssTriggered?: boolean }).__xssTriggered).toBeUndefined();
  });
});
