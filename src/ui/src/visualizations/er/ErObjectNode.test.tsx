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

  const view = render(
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

  return { ...view, onToggleExpand, onHoverFkColumn };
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

  it('shows only header with column count for tables and VISTA badge for views when detailLevel is names', () => {
    const schema = createVentasFixtureSchema();
    const pedidos = schema.objects.find((obj) => obj.name === 'pedidos')!;
    const view = schema.objects.find((obj) => obj.name === 'v_resumen_ventas')!;

    const { unmount } = renderNode(pedidos, { detailLevel: 'names' });
    expect(screen.getByText('pedidos')).toBeInTheDocument();
    expect(screen.getByTitle('14 columnas')).toHaveTextContent('14');
    expect(document.querySelectorAll('[data-column-name]')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /columnas más/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Sin claves definidas')).not.toBeInTheDocument();

    unmount();

    renderNode(view, { detailLevel: 'names' });
    expect(screen.getByText('v_resumen_ventas')).toBeInTheDocument();
    expect(screen.getByText('VISTA')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-column-name]')).toHaveLength(0);
    expect(screen.queryByText('Sin claves definidas')).not.toBeInTheDocument();
  });

  it('uses singular Spanish column count tooltip when a table has exactly one column', () => {
    const singleColumnTable: SchemaObject = {
      id: 'main.flags',
      schema: 'main',
      name: 'flags',
      kind: 'table',
      columns: [
        {
          ordinal: 0,
          name: 'id',
          dataType: 'INTEGER',
          isNullable: false,
          isPrimaryKey: true,
          primaryKeyOrdinal: 1,
          isForeignKey: false,
          isUnique: false,
          defaultValue: null,
          comment: null,
        },
      ],
      foreignKeys: [],
      indexes: [],
    };

    renderNode(singleColumnTable, { detailLevel: 'names' });
    expect(screen.getByTitle('1 columna')).toHaveTextContent('1');
  });

  it('shows only PK/FK/UK columns for pedidos when detailLevel is keys and omits non-key columns', () => {
    const schema = createVentasFixtureSchema();
    const pedidos = schema.objects.find((obj) => obj.name === 'pedidos')!;

    renderNode(pedidos, { detailLevel: 'keys' });

    const renderedColumns = Array.from(document.querySelectorAll('[data-column-name]')).map((el) =>
      el.getAttribute('data-column-name'),
    );
    expect(renderedColumns).toEqual([
      'id',
      'numero_comprobante',
      'cliente_id',
      'direccion_envio_id',
      'direccion_facturacion_id',
      'vendedor_id',
    ]);
    expect(screen.queryByText('fecha_emision')).not.toBeInTheDocument();
    expect(screen.queryByText('subtotal')).not.toBeInTheDocument();
    expect(screen.queryByText('observaciones')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /columnas más/i })).not.toBeInTheDocument();
  });

  it('shows Spanish fallback when keys detail level has no defined keys for auditoria_raw and v_resumen_ventas', () => {
    const schema = createVentasFixtureSchema();
    const sinClaves = schema.objects.find((obj) => obj.name === 'auditoria_raw')!;
    const view = schema.objects.find((obj) => obj.name === 'v_resumen_ventas')!;

    const { unmount } = renderNode(sinClaves, { detailLevel: 'keys' });
    expect(screen.getByText('Sin claves definidas')).toBeInTheDocument();

    unmount();

    renderNode(view, { detailLevel: 'keys' });
    expect(screen.getByText('VISTA')).toBeInTheDocument();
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
