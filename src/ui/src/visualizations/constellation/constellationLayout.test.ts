import { describe, expect, it } from 'vitest';
import {
  createBenchmark100FixtureSchema,
  createVentasFixtureSchema,
} from '../../bridge/mockFixtures';
import type { ColumnSchema, DatabaseSchema, ForeignKeyRelation, SchemaObject } from '../../bridge/protocol';
import {
  buildConstellationLayout,
  CONSTELLATION_HALO_GAP,
  CONSTELLATION_HALO_PADDING,
  CONSTELLATION_MAX_DIAMETER,
  CONSTELLATION_MIN_DIAMETER,
  CONSTELLATION_NODE_GAP,
  type ConstellationLayoutResult,
} from './constellationLayout';

function makeColumn(
  ordinal: number,
  name: string,
  dataType: string,
  options: Partial<Omit<ColumnSchema, 'ordinal' | 'name' | 'dataType'>> = {},
): ColumnSchema {
  return {
    ordinal,
    name,
    dataType,
    isNullable: options.isNullable ?? false,
    isPrimaryKey: options.isPrimaryKey ?? false,
    primaryKeyOrdinal: options.primaryKeyOrdinal ?? (options.isPrimaryKey ? 1 : null),
    isForeignKey: options.isForeignKey ?? false,
    isUnique: options.isUnique ?? false,
    defaultValue: options.defaultValue ?? null,
    comment: options.comment ?? null,
  };
}

function makeTable(
  schema: string,
  name: string,
  foreignKeys: ForeignKeyRelation[] = [],
  extraColumns: ColumnSchema[] = [],
): SchemaObject {
  const id = `${schema}.${name}`;
  return {
    id,
    schema,
    name,
    kind: 'table',
    columns: [makeColumn(0, 'id', 'INTEGER', { isPrimaryKey: true }), ...extraColumns],
    foreignKeys,
    indexes: [],
  };
}

function makeView(schema: string, name: string): SchemaObject {
  return {
    id: `${schema}.${name}`,
    schema,
    name,
    kind: 'view',
    columns: [makeColumn(0, 'id', 'INTEGER', { isNullable: true })],
    foreignKeys: [],
    indexes: [],
    viewSql: `CREATE VIEW ${name} AS SELECT 1 AS id;`,
  };
}

function makeFk(
  name: string,
  sourceSchema: string,
  sourceTable: string,
  sourceColumn: string,
  targetSchema: string,
  targetTable: string,
  targetColumn = 'id',
): ForeignKeyRelation {
  return {
    name,
    sourceObjectId: `${sourceSchema}.${sourceTable}`,
    sourceSchema,
    sourceTable,
    sourceColumns: [sourceColumn],
    targetObjectId: `${targetSchema}.${targetTable}`,
    targetSchema,
    targetTable,
    targetColumns: [targetColumn],
    isNullable: false,
    onDelete: 'NO ACTION',
    onUpdate: 'NO ACTION',
  };
}

function assertGeometryInvariants(result: ConstellationLayoutResult): void {
  // 1) Node diameter bounds and exact top-left / center alignment.
  for (const node of result.nodes) {
    expect(node.diameter).toBeGreaterThanOrEqual(CONSTELLATION_MIN_DIAMETER);
    expect(node.diameter).toBeLessThanOrEqual(CONSTELLATION_MAX_DIAMETER);
    expect(node.radius).toBe(node.diameter / 2);
    expect(node.x).toBe(node.cx - node.diameter / 2);
    expect(node.y).toBe(node.cy - node.diameter / 2);
    expect(Number.isFinite(node.x)).toBe(true);
    expect(Number.isFinite(node.y)).toBe(true);
  }

  // 2) Exhaustive O(N^2) check: zero node overlaps globally (center dist >= r_i + r_j + 28).
  const nodeOverlaps: string[] = [];
  for (let i = 0; i < result.nodes.length; i += 1) {
    const a = result.nodes[i]!;
    for (let j = i + 1; j < result.nodes.length; j += 1) {
      const b = result.nodes[j]!;
      const dist = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      const minRequired = a.radius + b.radius + CONSTELLATION_NODE_GAP;
      if (dist < minRequired) {
        nodeOverlaps.push(`${a.id}<->${b.id} (${dist.toFixed(2)} < ${minRequired})`);
      }
    }
  }
  expect(nodeOverlaps, `Unexpected node overlaps: ${nodeOverlaps.slice(0, 5).join(', ')}`).toEqual([]);

  // 3) Exhaustive O(C^2) check: zero halo overlaps globally (center dist >= rA + rB + 64).
  const haloOverlaps: string[] = [];
  for (let i = 0; i < result.clusters.length; i += 1) {
    const a = result.clusters[i]!;
    for (let j = i + 1; j < result.clusters.length; j += 1) {
      const b = result.clusters[j]!;
      const dist = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      const minRequired = a.radius + b.radius + CONSTELLATION_HALO_GAP;
      if (dist < minRequired) {
        haloOverlaps.push(`${a.id}<->${b.id} (${dist.toFixed(2)} < ${minRequired})`);
      }
    }
  }
  expect(haloOverlaps, `Unexpected halo overlaps: ${haloOverlaps.slice(0, 5).join(', ')}`).toEqual([]);

  // 4) Exact enclosing halo radius guarantee for every cluster.
  const clusterObjectCount = result.clusters.reduce((sum, c) => sum + c.objectIds.length, 0);
  expect(clusterObjectCount).toBe(result.nodes.length);

  for (const halo of result.clusters) {
    let maxDistFromCenter = 0;
    let maxNodeRadius = 0;
    for (const objectId of halo.objectIds) {
      const node = result.nodeById.get(objectId);
      expect(node).toBeDefined();
      const dist = Math.hypot(node!.cx - halo.cx, node!.cy - halo.cy);
      maxDistFromCenter = Math.max(maxDistFromCenter, dist);
      maxNodeRadius = Math.max(maxNodeRadius, node!.radius);
      expect(dist + node!.radius + CONSTELLATION_HALO_PADDING).toBeLessThanOrEqual(halo.radius + 1e-6);
    }
    expect(halo.radius).toBeGreaterThanOrEqual(
      maxDistFromCenter + maxNodeRadius + CONSTELLATION_HALO_PADDING,
    );
  }
}

function createMultiSchemaFixture(): DatabaseSchema {
  return {
    name: 'enterprise_multi.sql',
    engine: 'postgresql',
    sourceLabel: 'mock://enterprise_multi',
    loadedAtUtc: '2026-12-29T00:00:00Z',
    warnings: [],
    objects: [
      makeTable('auth', 'users'),
      makeTable('auth', 'roles'),
      makeTable('auth', 'user_roles', [
        makeFk('fk_ur_user', 'auth', 'user_roles', 'user_id', 'auth', 'users'),
        makeFk('fk_ur_role', 'auth', 'user_roles', 'role_id', 'auth', 'roles'),
      ]),
      makeTable('sales', 'orders', [
        makeFk('fk_orders_user', 'sales', 'orders', 'user_id', 'auth', 'users'),
      ]),
      makeTable('sales', 'order_lines', [
        makeFk('fk_lines_order', 'sales', 'order_lines', 'order_id', 'sales', 'orders'),
        makeFk('fk_lines_product', 'sales', 'order_lines', 'product_id', 'inventory', 'products'),
      ]),
      makeView('sales', 'v_daily_sales'),
      makeTable('inventory', 'products'),
      makeTable('inventory', 'warehouses'),
      makeTable('inventory', 'stock_levels', [
        makeFk('fk_stock_prod', 'inventory', 'stock_levels', 'product_id', 'inventory', 'products'),
        makeFk('fk_stock_wh', 'inventory', 'stock_levels', 'warehouse_id', 'inventory', 'warehouses'),
      ]),
    ],
  };
}

function createSynthetic500ModularFixture(): DatabaseSchema {
  const objects: SchemaObject[] = [];
  const moduleCount = 25;
  const tablesPerModule = 20;

  for (let m = 0; m < moduleCount; m += 1) {
    const modPad = String(m).padStart(2, '0');
    const hubName = `m${modPad}_t00`;

    for (let t = 0; t < tablesPerModule; t += 1) {
      const tPad = String(t).padStart(2, '0');
      const name = `m${modPad}_t${tPad}`;
      const fks: ForeignKeyRelation[] = [];

      if (t > 0) {
        fks.push(makeFk(`fk_${name}_hub`, 'main', name, 'hub_id', 'main', hubName));
        if (t > 1) {
          const prevName = `m${modPad}_t${String(t - 1).padStart(2, '0')}`;
          fks.push(makeFk(`fk_${name}_prev`, 'main', name, 'prev_id', 'main', prevName));
        }
      } else if (m > 0) {
        const prevModHub = `m${String(m - 1).padStart(2, '0')}_t00`;
        fks.push(makeFk(`fk_${name}_root`, 'main', name, 'root_id', 'main', 'm00_t00'));
        fks.push(makeFk(`fk_${name}_prevmod`, 'main', name, 'prev_mod_id', 'main', prevModHub));
      }

      objects.push(makeTable('main', name, fks));
    }
  }

  for (let v = 0; v < 20; v += 1) {
    objects.push(makeView('main', `v_report_${String(v).padStart(2, '0')}`));
  }

  return {
    name: 'synthetic_500.sqlite',
    engine: 'sqlite',
    sourceLabel: 'mock://synthetic_500.sqlite',
    loadedAtUtc: '2026-12-29T00:00:00Z',
    warnings: [],
    objects,
  };
}

function createSynthetic500ChainHubFixture(): DatabaseSchema {
  const objects: SchemaObject[] = [];

  for (let i = 0; i < 500; i += 1) {
    const padded = String(i).padStart(3, '0');
    const name = `table_${padded}`;
    const fks: ForeignKeyRelation[] = [];

    if (i > 0) {
      const prev = `table_${String(i - 1).padStart(3, '0')}`;
      fks.push(makeFk(`fk_${name}_0`, 'main', name, 'parent_id', 'main', prev));
    }
    if (i > 5 && i % 5 === 0) {
      fks.push(makeFk(`fk_${name}_1`, 'main', name, 'hub_id', 'main', 'table_000'));
    }

    objects.push(makeTable('main', name, fks));
  }

  return {
    name: 'benchmark_500_chain.sqlite',
    engine: 'sqlite',
    sourceLabel: 'mock://benchmark_500_chain.sqlite',
    loadedAtUtc: '2026-12-29T00:00:00Z',
    warnings: [],
    objects,
  };
}

describe('constellationLayout', () => {
  it('handles an empty schema cleanly', () => {
    const emptySchema: DatabaseSchema = {
      name: 'empty.sqlite',
      engine: 'sqlite',
      sourceLabel: 'mock://empty.sqlite',
      loadedAtUtc: '2026-12-29T00:00:00Z',
      objects: [],
      warnings: [],
    };

    const result = buildConstellationLayout(emptySchema);

    expect(result.nodes).toEqual([]);
    expect(result.edges).toEqual([]);
    expect(result.clusters).toEqual([]);
    expect(result.tableCount).toBe(0);
    expect(result.viewCount).toBe(0);
    expect(result.relationCount).toBe(0);
    expect(result.bounds).toEqual({ minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 });
  });

  it('handles a single isolated table, self-loop-only table, and all-isolated tables/views', () => {
    const singleTableSchema: DatabaseSchema = {
      name: 'single.sqlite',
      engine: 'sqlite',
      sourceLabel: 'mock://single.sqlite',
      loadedAtUtc: '2026-12-29T00:00:00Z',
      warnings: [],
      objects: [makeTable('main', 'settings')],
    };

    const single = buildConstellationLayout(singleTableSchema);
    expect(single.tableCount).toBe(1);
    expect(single.viewCount).toBe(0);
    expect(single.relationCount).toBe(0);
    expect(single.clusters).toHaveLength(1);
    expect(single.clusters[0]?.kind).toBe('isolated');
    expect(single.clusters[0]?.label).toBe('Sin relaciones');
    expect(single.nodes[0]?.diameter).toBe(CONSTELLATION_MIN_DIAMETER);
    expect(single.nodes[0]?.isHub).toBe(false);
    assertGeometryInvariants(single);

    const selfLoopOnlySchema: DatabaseSchema = {
      name: 'self_only.sqlite',
      engine: 'sqlite',
      sourceLabel: 'mock://self_only.sqlite',
      loadedAtUtc: '2026-12-29T00:00:00Z',
      warnings: [],
      objects: [
        makeTable('main', 'categories', [
          makeFk('fk_cat_parent', 'main', 'categories', 'parent_id', 'main', 'categories'),
        ]),
      ],
    };

    const selfOnly = buildConstellationLayout(selfLoopOnlySchema);
    expect(selfOnly.relationCount).toBe(1);
    expect(selfOnly.edges).toHaveLength(1);
    expect(selfOnly.edges[0]?.isSelfLoop).toBe(true);
    expect(selfOnly.nodes[0]?.degree).toBe(1);
    expect(selfOnly.adjacencyMap.get('main.categories')?.size).toBe(0);
    expect(selfOnly.connectedEdgeIdsByObject.get('main.categories')?.size).toBe(1);
    expect(selfOnly.clusters[0]?.kind).toBe('core');
    assertGeometryInvariants(selfOnly);

    const allIsolatedSchema: DatabaseSchema = {
      name: 'isolated.sqlite',
      engine: 'sqlite',
      sourceLabel: 'mock://isolated.sqlite',
      loadedAtUtc: '2026-12-29T00:00:00Z',
      warnings: [],
      objects: [
        makeTable('main', 'logs'),
        makeTable('main', 'configs'),
        makeTable('main', 'temp_import'),
        makeView('main', 'v_logs'),
        makeView('main', 'v_configs'),
      ],
    };

    const isolated = buildConstellationLayout(allIsolatedSchema);
    expect(isolated.tableCount).toBe(3);
    expect(isolated.viewCount).toBe(2);
    expect(isolated.relationCount).toBe(0);
    expect(isolated.edges).toHaveLength(0);
    expect(isolated.clusters.map((c) => c.kind)).toEqual(['isolated', 'views']);
    expect(isolated.clusters.map((c) => c.label)).toEqual(['Sin relaciones', 'Vistas']);
    for (const node of isolated.nodes) {
      expect(node.diameter).toBe(CONSTELLATION_MIN_DIAMETER);
      expect(node.degree).toBe(0);
      expect(node.isHub).toBe(false);
    }
    assertGeometryInvariants(isolated);
  });

  it('lays out ventas.sqlite with consolidated parallel FKs, clean self-loop, clusters and zero overlaps', () => {
    const schema = createVentasFixtureSchema();
    const result = buildConstellationLayout(schema);

    expect(result.tableCount).toBe(6);
    expect(result.viewCount).toBe(1);
    expect(result.relationCount).toBe(7);

    // Parallel FKs pedidos -> direcciones consolidated into 1 visual edge with relationCount: 2.
    expect(result.edges).toHaveLength(6);
    const pedidosToDirecciones = result.edges.filter(
      (edge) => edge.source === 'main.pedidos' && edge.target === 'main.direcciones',
    );
    expect(pedidosToDirecciones).toHaveLength(1);
    expect(pedidosToDirecciones[0]?.relationCount).toBe(2);
    expect(pedidosToDirecciones[0]?.relations).toHaveLength(2);
    expect(pedidosToDirecciones[0]?.labelText).toBe('2 relaciones');
    expect(pedidosToDirecciones[0]?.isSelfLoop).toBe(false);

    // Self-loop on empleados handled cleanly without double-counting adjacency.
    const selfLoop = result.edges.find(
      (edge) => edge.source === 'main.empleados' && edge.target === 'main.empleados',
    );
    expect(selfLoop).toBeDefined();
    expect(selfLoop?.isSelfLoop).toBe(true);
    expect(selfLoop?.relationCount).toBe(1);
    expect(selfLoop?.labelText).toBe('jefe_id → id');

    const empleadosNode = result.nodeById.get('main.empleados')!;
    expect(empleadosNode.degree).toBe(2);
    expect(empleadosNode.outDegree).toBe(1);
    expect(empleadosNode.inDegree).toBe(2);
    expect(result.adjacencyMap.get('main.empleados')?.has('main.empleados')).toBe(false);
    expect(result.adjacencyMap.get('main.empleados')?.has('main.pedidos')).toBe(true);
    expect(result.connectedEdgeIdsByObject.get('main.empleados')?.has(selfLoop!.id)).toBe(true);

    // Diameters, hub flags, and key summaries.
    const pedidosNode = result.nodeById.get('main.pedidos')!;
    const direccionesNode = result.nodeById.get('main.direcciones')!;
    const auditoriaNode = result.nodeById.get('main.sin_claves')!;
    const viewNode = result.nodeById.get('main.v_resumen_ventas')!;

    expect(pedidosNode.isHub).toBe(true);
    expect(direccionesNode.isHub).toBe(true);
    expect(auditoriaNode.diameter).toBe(CONSTELLATION_MIN_DIAMETER);
    expect(viewNode.diameter).toBe(CONSTELLATION_MIN_DIAMETER);
    expect(pedidosNode.diameter).toBeGreaterThan(auditoriaNode.diameter);
    expect(pedidosNode.diameter).toBe(CONSTELLATION_MAX_DIAMETER);
    expect(pedidosNode.keySummary).toEqual({
      pkCount: 1,
      fkCount: 4,
      ukCount: 1,
      relationCount: 5,
    });

    // Clusters: core around pedidos, isolated table, and views cluster.
    const coreCluster = result.clusters.find((c) => c.kind === 'core');
    const isolatedCluster = result.clusters.find((c) => c.kind === 'isolated');
    const viewsCluster = result.clusters.find((c) => c.kind === 'views');

    expect(coreCluster?.label).toBe('Núcleo: pedidos');
    expect(coreCluster?.hubObjectId).toBe('main.pedidos');
    expect(coreCluster?.objectIds).toHaveLength(5);

    expect(isolatedCluster?.label).toBe('Sin relaciones');
    expect(isolatedCluster?.objectIds).toEqual(['main.sin_claves']);

    expect(viewsCluster?.label).toBe('Vistas');
    expect(viewsCluster?.objectIds).toEqual(['main.v_resumen_ventas']);
    expect(viewNode.clusterKind).toBe('views');

    assertGeometryInvariants(result);
  });

  it('groups multi-schema fixtures into schema-named clusters with cross-cluster edge metadata', () => {
    const schema = createMultiSchemaFixture();
    const result = buildConstellationLayout(schema);

    expect(result.showSchemaPrefix).toBe(true);
    expect(result.clusters).toHaveLength(3);
    expect(result.clusters.every((c) => c.kind === 'schema')).toBe(true);

    const clusterLabels = result.clusters.map((c) => c.label).sort();
    expect(clusterLabels).toEqual(['auth', 'inventory', 'sales']);

    const crossClusterEdge = result.edges.find(
      (e) => e.source === 'sales.orders' && e.target === 'auth.users',
    );
    expect(crossClusterEdge?.isCrossCluster).toBe(true);

    const intraClusterEdge = result.edges.find(
      (e) => e.source === 'sales.order_lines' && e.target === 'sales.orders',
    );
    expect(intraClusterEdge?.isCrossCluster).toBe(false);

    assertGeometryInvariants(result);
  });

  it('safely skips orphan foreign keys whose source or target is absent from schema.objects', () => {
    const schema = createVentasFixtureSchema();
    schema.objects[0]!.foreignKeys.push(
      {
        name: 'fk_missing_target',
        sourceObjectId: 'main.clientes',
        sourceSchema: 'main',
        sourceTable: 'clientes',
        sourceColumns: ['ghost_id'],
        targetObjectId: 'main.non_existent_table',
        targetSchema: 'main',
        targetTable: 'non_existent_table',
        targetColumns: ['id'],
        isNullable: true,
      },
      {
        name: 'fk_missing_source',
        sourceObjectId: 'main.ghost_source',
        sourceSchema: 'main',
        sourceTable: 'ghost_source',
        sourceColumns: ['cliente_id'],
        targetObjectId: 'main.clientes',
        targetSchema: 'main',
        targetTable: 'clientes',
        targetColumns: ['id'],
        isNullable: true,
      },
    );

    const result = buildConstellationLayout(schema);
    expect(result.relationCount).toBe(7);
    expect(result.edges.some((e) => e.target === 'main.non_existent_table')).toBe(false);
    expect(result.edges.some((e) => e.source === 'main.ghost_source')).toBe(false);
  });

  it('partitions benchmark_100 into balanced core clusters + Vistas, is deterministic, and runs < 150ms', () => {
    const schema = createBenchmark100FixtureSchema();

    const startMs = performance.now();
    const first = buildConstellationLayout(schema);
    const elapsedMs = performance.now() - startMs;
    const second = buildConstellationLayout(schema);

    // Also test determinism when input object order is reversed.
    const reversedSchema: DatabaseSchema = {
      ...schema,
      objects: [...schema.objects].reverse(),
    };
    const reversed = buildConstellationLayout(reversedSchema);

    expect(elapsedMs).toBeLessThan(150);
    expect(first.tableCount).toBe(100);
    expect(first.viewCount).toBe(10);
    expect(first.relationCount).toBe(117);

    const table000 = first.nodeById.get('main.table_000')!;
    expect(table000.isHub).toBe(true);
    expect(table000.diameter).toBe(CONSTELLATION_MAX_DIAMETER);
    expect(table000.degree).toBe(19);

    const coreClusters = first.clusters.filter((c) => c.kind === 'core');
    const viewsClusters = first.clusters.filter((c) => c.kind === 'views');
    expect(coreClusters.length).toBeGreaterThanOrEqual(4);
    expect(viewsClusters).toHaveLength(1);
    expect(viewsClusters[0]?.label).toBe('Vistas');
    expect(viewsClusters[0]?.objectIds).toHaveLength(10);

    // Central core cluster anchored by table_000 at origin.
    const hubCluster = coreClusters.find((c) => c.hubObjectId === 'main.table_000');
    expect(hubCluster).toBeDefined();
    expect(hubCluster?.label).toBe('Núcleo: table_000');
    expect(hubCluster?.cx).toBe(0);
    expect(hubCluster?.cy).toBe(0);

    // Balanced community sizes (no giant undifferentiated blob).
    for (const cluster of coreClusters) {
      expect(cluster.objectIds.length).toBeLessThanOrEqual(20);
      expect(cluster.objectIds.length).toBeGreaterThanOrEqual(5);
    }

    assertGeometryInvariants(first);

    // Exact determinism across repeated runs and permuted input ordering.
    const snapshot = (layout: ConstellationLayoutResult) => ({
      clusters: layout.clusters,
      nodes: layout.nodes.map((n) => ({
        id: n.id,
        x: n.x,
        y: n.y,
        cx: n.cx,
        cy: n.cy,
        d: n.diameter,
        hub: n.isHub,
      })),
      edges: layout.edges.map((e) => ({ id: e.id, count: e.relationCount })),
    });

    expect(snapshot(first)).toEqual(snapshot(second));
    expect(snapshot(first)).toEqual(snapshot(reversed));
  });

  it('handles synthetic 500-table modular and chain-hub schemas cleanly with zero overlaps and fast runtime', () => {
    const modularSchema = createSynthetic500ModularFixture();
    const t0 = performance.now();
    const modular = buildConstellationLayout(modularSchema);
    const modularMs = performance.now() - t0;

    expect(modular.tableCount).toBe(500);
    expect(modular.viewCount).toBe(20);
    expect(modularMs).toBeLessThan(300);

    const rootHub = modular.nodeById.get('main.m00_t00')!;
    expect(rootHub.isHub).toBe(true);
    expect(rootHub.diameter).toBe(CONSTELLATION_MAX_DIAMETER);

    const modularCores = modular.clusters.filter((c) => c.kind === 'core');
    expect(modularCores).toHaveLength(25);
    for (const cluster of modularCores) {
      expect(cluster.objectIds).toHaveLength(20);
    }
    expect(modular.clusters.find((c) => c.kind === 'views')?.objectIds).toHaveLength(20);
    assertGeometryInvariants(modular);

    const chainSchema = createSynthetic500ChainHubFixture();
    const t1 = performance.now();
    const chain = buildConstellationLayout(chainSchema);
    const chainMs = performance.now() - t1;

    expect(chain.tableCount).toBe(500);
    expect(chainMs).toBeLessThan(300);
    expect(chain.nodeById.get('main.table_000')?.isHub).toBe(true);
    expect(chain.nodeById.get('main.table_000')?.diameter).toBe(CONSTELLATION_MAX_DIAMETER);
    for (const cluster of chain.clusters) {
      expect(cluster.objectIds.length).toBeLessThanOrEqual(20);
      expect(cluster.objectIds.length).toBeGreaterThanOrEqual(5);
    }
    assertGeometryInvariants(chain);
  });

  it('handles extreme star topology (> 18 leaves on a single hub) cleanly without overlaps', () => {
    const objects: SchemaObject[] = [makeTable('main', 'mega_hub')];
    for (let i = 1; i <= 45; i += 1) {
      const leafName = `leaf_${String(i).padStart(2, '0')}`;
      objects.push(
        makeTable('main', leafName, [
          makeFk(`fk_${leafName}`, 'main', leafName, 'hub_id', 'main', 'mega_hub'),
        ]),
      );
    }

    const schema: DatabaseSchema = {
      name: 'star_46.sqlite',
      engine: 'sqlite',
      sourceLabel: 'mock://star_46.sqlite',
      loadedAtUtc: '2026-12-29T00:00:00Z',
      warnings: [],
      objects,
    };

    const result = buildConstellationLayout(schema);
    const megaHub = result.nodeById.get('main.mega_hub')!;
    expect(megaHub.isHub).toBe(true);
    expect(megaHub.diameter).toBe(CONSTELLATION_MAX_DIAMETER);
    expect(result.clusters.length).toBeGreaterThanOrEqual(2);
    expect(result.clusters.length).toBeLessThanOrEqual(6);
    assertGeometryInvariants(result);
  });
});
