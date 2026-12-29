import { render, screen } from '@testing-library/react';
import { Position, ReactFlowProvider } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import {
  createVentasFixtureSchema,
  createXssFixtureSchema,
} from '../../bridge/mockFixtures';
import type { ConstellationFlowNodeData } from './constellationFlowTypes';
import { buildConstellationLayout, type ConstellationNodeModel } from './constellationLayout';
import { ConstellationNode } from './ConstellationNode';

function renderConstellationNode(
  model: ConstellationNodeModel,
  overrides: Partial<ConstellationFlowNodeData> = {},
) {
  const data: ConstellationFlowNodeData = {
    model,
    detailLevel: 'names',
    showSchemaPrefix: false,
    isSelected: false,
    isHovered: false,
    isNeighbor: false,
    isDimmed: false,
    ...overrides,
  };

  return render(
    <ReactFlowProvider>
      <ConstellationNode
        id={model.id}
        type="constellationNode"
        data={data}
        selected={data.isSelected}
        dragging={false}
        draggable
        selectable
        deletable={false}
        zIndex={1}
        isConnectable={false}
        positionAbsoluteX={0}
        positionAbsoluteY={0}
        sourcePosition={Position.Bottom}
        targetPosition={Position.Top}
      />
    </ReactFlowProvider>,
  );
}

describe('ConstellationNode', () => {
  it('renders a hub table with diameter sizing, degree counter, translate=no, and selection/dimmed attributes', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const pedidos = layout.nodeById.get('main.pedidos')!;

    renderConstellationNode(pedidos, {
      detailLevel: 'names',
      isSelected: true,
    });

    const node = screen.getByTestId('constellation-node');
    expect(node).toHaveAttribute('data-object-id', 'main.pedidos');
    expect(node).toHaveAttribute('data-object-kind', 'table');
    expect(node).toHaveAttribute('data-hub', 'true');
    expect(node).toHaveAttribute('data-diameter', String(pedidos.diameter));
    expect(node).toHaveAttribute('data-selected', 'true');
    expect(node).toHaveAttribute('data-dimmed', 'false');
    expect(node).toHaveStyle({ width: `${pedidos.diameter}px`, height: `${pedidos.diameter}px` });
    expect(screen.getByText('pedidos')).toHaveAttribute('translate', 'no');
    expect(screen.getByText(String(pedidos.degree))).toBeInTheDocument();
    expect(screen.queryByTestId('constellation-key-pill')).not.toBeInTheDocument();
  });

  it('renders a view node with view kind marker and compact key pill across detail levels', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const viewModel = layout.nodeById.get('main.v_resumen_ventas')!;

    const { unmount } = renderConstellationNode(viewModel, { detailLevel: 'names' });
    const namesNode = screen.getByTestId('constellation-node');
    expect(namesNode).toHaveAttribute('data-object-kind', 'view');
    expect(namesNode).toHaveAttribute('data-hub', 'false');
    expect(screen.getByText('v_resumen_ventas')).toHaveAttribute('translate', 'no');
    expect(screen.queryByTestId('constellation-key-pill')).not.toBeInTheDocument();
    unmount();

    renderConstellationNode(viewModel, { detailLevel: 'keys', isDimmed: true });
    expect(screen.getByTestId('constellation-node')).toHaveAttribute('data-dimmed', 'true');
    expect(screen.getByTestId('constellation-key-pill')).toHaveTextContent('VISTA · Sin claves');
  });

  it('renders key/relation pill only in keys detail level and omits it in all detail level', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const pedidos = layout.nodeById.get('main.pedidos')!;
    const sinClaves = layout.nodeById.get('main.sin_claves')!;

    const { unmount } = renderConstellationNode(pedidos, { detailLevel: 'keys' });
    expect(screen.getByTestId('constellation-key-pill')).toHaveTextContent(
      'PK · 4 FK · 1 UK · 5 rel.',
    );
    unmount();

    const { unmount: unmountEmpty } = renderConstellationNode(sinClaves, { detailLevel: 'keys' });
    expect(screen.getByTestId('constellation-key-pill')).toHaveTextContent('Sin claves');
    unmountEmpty();

    renderConstellationNode(pedidos, { detailLevel: 'all' });
    expect(screen.queryByTestId('constellation-key-pill')).not.toBeInTheDocument();
  });

  it('renders malicious SQL table names strictly as escaped literal text without executing XSS', () => {
    const layout = buildConstellationLayout(createXssFixtureSchema());
    const malicious = layout.nodes.find((item) => item.schemaObject.kind === 'table')!;

    renderConstellationNode(malicious, { detailLevel: 'keys' });

    expect(
      screen.getByText('<img src=x onerror="window.__xssTriggered=true">'),
    ).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
    expect((window as unknown as { __xssTriggered?: boolean }).__xssTriggered).toBeUndefined();
  });
});
