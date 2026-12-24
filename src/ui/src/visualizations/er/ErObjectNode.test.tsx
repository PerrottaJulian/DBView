import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Position, ReactFlowProvider } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createVentasFixtureSchema,
  createXssFixtureSchema,
} from '../../bridge/mockFixtures';
import type { SchemaObject } from '../../bridge/protocol';
import type { ErObjectNodeData } from './erGraphMapper';
import { ErObjectNode } from './ErObjectNode';

function renderNode(
  schemaObject: SchemaObject,
  overrides: Partial<ErObjectNodeData> = {},
) {
  const onToggleExpand = overrides.onToggleExpand ?? vi.fn();
  const onHoverFkColumn = overrides.onHoverFkColumn ?? vi.fn();

  const data: ErObjectNodeData = {
    schemaObject,
    detailLevel: 'all',
    showSchemaPrefix: false,
    isHub: false,
    isSelected: false,
    isDimmed: false,
    isExpanded: false,
    highlightedColumnNames: [],
    hoveredFkColumnName: null,
    onToggleExpand,
    onHoverFkColumn,
    ...overrides,
  };

  render(
    <ReactFlowProvider>
      <ErObjectNode
        id={schemaObject.id}
        type="erObject"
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
        sourcePosition={Position.Right}
        targetPosition={Position.Left}
      />
    </ReactFlowProvider>,
  );

  return { onToggleExpand, onHoverFkColumn };
}

describe('ErObjectNode', () => {
  it('renders a table with PK/FK/UK badges, translate=no and column cap footer', async () => {
    const user = userEvent.setup();
    const schema = createVentasFixtureSchema();
    const pedidos = schema.objects.find((obj) => obj.name === 'pedidos')!;

    const { onToggleExpand } = renderNode(pedidos);

    expect(screen.getByText('pedidos')).toHaveAttribute('translate', 'no');
    expect(screen.getByText('PK')).toBeInTheDocument();
    expect(screen.getAllByText('FK').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('UK')).toBeInTheDocument();

    const expandButton = screen.getByRole('button', { name: /\+ 2 columnas más/i });
    await user.click(expandButton);
    expect(onToggleExpand).toHaveBeenCalledWith('main.pedidos');
  });

  it('renders a view with VISTA badge and dashed object kind marker', () => {
    const schema = createVentasFixtureSchema();
    const view = schema.objects.find((obj) => obj.kind === 'view')!;

    renderNode(view);

    const node = screen.getByTestId('er-node');
    expect(node).toHaveAttribute('data-object-kind', 'view');
    expect(screen.getByText('VISTA')).toBeInTheDocument();
    expect(screen.getByText('v_resumen_ventas')).toBeInTheDocument();
  });

  it('shows Spanish fallback when keys detail level has no defined keys', () => {
    const schema = createVentasFixtureSchema();
    const sinClaves = schema.objects.find((obj) => obj.name === 'auditoria_raw')!;

    renderNode(sinClaves, { detailLevel: 'keys' });

    expect(screen.getByText('Sin claves definidas')).toBeInTheDocument();
  });

  it('renders malicious SQL identifiers strictly as literal text without executing XSS', () => {
    const schema = createXssFixtureSchema();
    const malicious = schema.objects[0]!;

    renderNode(malicious);

    expect(screen.getByText('<img src=x onerror="window.__xssTriggered=true">')).toBeInTheDocument();
    expect(screen.getByText('<script>window.__xssTriggered=true</script>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
    expect((window as unknown as { __xssTriggered?: boolean }).__xssTriggered).toBeUndefined();
  });
});
