import { describe, expect, it } from 'vitest';
import {
  createBenchmark100FixtureSchema,
  createVentasFixtureSchema,
} from '../../bridge/mockFixtures';
import {
  buildErGraphModel,
  ER_MAX_VISIBLE_COLUMNS,
  estimateNodeDimensions,
  formatRelationMicroLabel,
} from './erGraphMapper';

describe('erGraphMapper', () => {
  it('maps tables, views, self-FKs and multiple FKs between the same tables with unique edge IDs', () => {
    const schema = createVentasFixtureSchema();
    const model = buildErGraphModel(schema, 'all');

    expect(model.tableCount).toBe(6);
    expect(model.viewCount).toBe(1);
    expect(model.relationCount).toBe(7);

    const edgeIds = new Set(model.edges.map((edge) => edge.id));
    expect(edgeIds.size).toBe(model.edges.length);

    const pedidosToDirecciones = model.edges.filter(
      (edge) => edge.source === 'main.pedidos' && edge.target === 'main.direcciones',
    );
    expect(pedidosToDirecciones).toHaveLength(2);

    const selfEdge = model.edges.find(
      (edge) => edge.source === 'main.empleados' && edge.target === 'main.empleados',
    );
    expect(selfEdge).toBeDefined();
    expect(selfEdge?.data?.labelText).toBe('jefe_id → id');
    expect(selfEdge?.data?.isSelfLoop).toBe(true);
    expect(selfEdge?.data?.selfLoopIndex).toBe(0);

    const normalEdge = model.edges.find(
      (edge) => edge.source === 'main.pedidos' && edge.target === 'main.clientes',
    );
    expect(normalEdge?.data?.isSelfLoop).toBe(false);
  });

  it('staggers selfLoopIndex when a table has multiple self-referencing foreign keys', () => {
    const schema = createVentasFixtureSchema();
    const empleados = schema.objects.find((obj) => obj.name === 'empleados')!;
    empleados.foreignKeys.push({
      name: 'fk_empleados_mentor',
      sourceObjectId: 'main.empleados',
      sourceSchema: 'main',
      sourceTable: 'empleados',
      sourceColumns: ['mentor_id'],
      targetObjectId: 'main.empleados',
      targetSchema: 'main',
      targetTable: 'empleados',
      targetColumns: ['id'],
      isNullable: true,
    });

    const model = buildErGraphModel(schema, 'all');
    const selfEdges = model.edges.filter(
      (edge) => edge.source === 'main.empleados' && edge.target === 'main.empleados',
    );
    expect(selfEdges).toHaveLength(2);
    expect(selfEdges.map((edge) => edge.data?.selfLoopIndex)).toEqual([0, 1]);
  });

  it('caps node height estimation at 12 visible columns when collapsed and expands when requested', () => {
    const schema = createVentasFixtureSchema();
    const pedidos = schema.objects.find((obj) => obj.name === 'pedidos')!;
    expect(pedidos.columns.length).toBeGreaterThan(ER_MAX_VISIBLE_COLUMNS);

    const collapsed = estimateNodeDimensions(pedidos, 'all', false);
    const expanded = estimateNodeDimensions(pedidos, 'all', true);
    const namesOnly = estimateNodeDimensions(pedidos, 'names', false);

    expect(expanded.height).toBeGreaterThan(collapsed.height);
    expect(collapsed.height).toBeGreaterThan(namesOnly.height);
  });

  it('skips orphan foreign keys whose target object does not exist in schema', () => {
    const schema = createVentasFixtureSchema();
    schema.objects[0]!.foreignKeys.push({
      name: 'fk_orphan',
      sourceObjectId: schema.objects[0]!.id,
      sourceSchema: 'main',
      sourceTable: 'clientes',
      sourceColumns: ['ext_id'],
      targetObjectId: 'main.tabla_inexistente',
      targetSchema: 'main',
      targetTable: 'tabla_inexistente',
      targetColumns: ['id'],
      isNullable: true,
    });

    const model = buildErGraphModel(schema, 'all');
    expect(model.edges.some((e) => e.target === 'main.tabla_inexistente')).toBe(false);
  });

  it('maps the synthetic 100-table + 10-view benchmark fixture and flags hub nodes', () => {
    const schema = createBenchmark100FixtureSchema();
    const model = buildErGraphModel(schema, 'all');

    expect(model.tableCount).toBe(100);
    expect(model.viewCount).toBe(10);
    expect(model.relationCount).toBe(117);
    expect(model.hubObjectIds.has('main.table_000')).toBe(true);
  });

  it('formats composite foreign key micro-labels cleanly', () => {
    const label = formatRelationMicroLabel({
      name: 'fk_comp',
      sourceObjectId: 'main.a',
      sourceSchema: 'main',
      sourceTable: 'a',
      sourceColumns: ['tenant_id', 'order_code'],
      targetObjectId: 'main.b',
      targetSchema: 'main',
      targetTable: 'b',
      targetColumns: ['tenant_id', 'code'],
      isNullable: false,
    });

    expect(label).toBe('tenant_id, order_code → tenant_id, code');
  });
});
