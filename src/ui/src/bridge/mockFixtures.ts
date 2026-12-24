import type {
  ColumnSchema,
  DatabaseSchema,
  ForeignKeyRelation,
  RecentConnectionEntry,
  SchemaObject,
} from './protocol';

export const MOCK_PATHS = {
  ventas: 'C:\\fixtures\\ventas.sqlite',
  benchmark100: 'C:\\fixtures\\benchmark_100.sqlite',
  xss: 'C:\\fixtures\\seguridad_xss.sqlite',
  corrupto: 'C:\\fixtures\\corrupto.sqlite',
} as const;

export function createInitialMockRecents(): RecentConnectionEntry[] {
  return [
    {
      id: 'mock-ventas',
      displayName: 'ventas.sqlite',
      engine: 'sqlite',
      targetPath: MOCK_PATHS.ventas,
      lastOpenedUtc: '2026-12-24T13:10:00Z',
      existsOnDisk: true,
    },
    {
      id: 'mock-benchmark-100',
      displayName: 'benchmark_100.sqlite',
      engine: 'sqlite',
      targetPath: MOCK_PATHS.benchmark100,
      lastOpenedUtc: '2026-12-24T12:45:00Z',
      existsOnDisk: true,
    },
    {
      id: 'mock-xss',
      displayName: 'seguridad_xss.sqlite',
      engine: 'sqlite',
      targetPath: MOCK_PATHS.xss,
      lastOpenedUtc: '2026-12-24T11:30:00Z',
      existsOnDisk: true,
    },
    {
      id: 'mock-corrupto',
      displayName: 'corrupto.sqlite',
      engine: 'sqlite',
      targetPath: MOCK_PATHS.corrupto,
      lastOpenedUtc: '2026-12-24T10:00:00Z',
      existsOnDisk: true,
    },
  ];
}

function col(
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

export function createVentasFixtureSchema(): DatabaseSchema {
  const objetos: SchemaObject[] = [
    {
      id: 'main.clientes',
      schema: 'main',
      name: 'clientes',
      kind: 'table',
      columns: [
        col(0, 'id', 'INTEGER', { isPrimaryKey: true }),
        col(1, 'razon_social', 'TEXT'),
        col(2, 'email', 'TEXT', { isUnique: true }),
        col(3, 'telefono', 'TEXT', { isNullable: true }),
        col(4, 'segmento', 'TEXT', { defaultValue: "'pyme'" }),
      ],
      foreignKeys: [],
      indexes: [
        { name: 'idx_clientes_email', columns: ['email'], isUnique: true, isPrimaryKey: false },
      ],
    },
    {
      id: 'main.direcciones',
      schema: 'main',
      name: 'direcciones',
      kind: 'table',
      columns: [
        col(0, 'id', 'INTEGER', { isPrimaryKey: true }),
        col(1, 'cliente_id', 'INTEGER', { isForeignKey: true }),
        col(2, 'calle', 'TEXT'),
        col(3, 'ciudad', 'TEXT'),
        col(4, 'codigo_postal', 'TEXT', { isNullable: true }),
      ],
      foreignKeys: [
        {
          name: 'fk_direcciones_0',
          sourceObjectId: 'main.direcciones',
          sourceSchema: 'main',
          sourceTable: 'direcciones',
          sourceColumns: ['cliente_id'],
          targetObjectId: 'main.clientes',
          targetSchema: 'main',
          targetTable: 'clientes',
          targetColumns: ['id'],
          isNullable: false,
          onDelete: 'CASCADE',
          onUpdate: 'NO ACTION',
        },
      ],
      indexes: [
        { name: 'idx_direcciones_cliente', columns: ['cliente_id'], isUnique: false, isPrimaryKey: false },
      ],
    },
    {
      id: 'main.empleados',
      schema: 'main',
      name: 'empleados',
      kind: 'table',
      columns: [
        col(0, 'id', 'INTEGER', { isPrimaryKey: true }),
        col(1, 'nombre', 'TEXT'),
        col(2, 'legajo', 'TEXT', { isUnique: true }),
        col(3, 'jefe_id', 'INTEGER', { isForeignKey: true, isNullable: true }),
      ],
      foreignKeys: [
        {
          name: 'fk_empleados_0',
          sourceObjectId: 'main.empleados',
          sourceSchema: 'main',
          sourceTable: 'empleados',
          sourceColumns: ['jefe_id'],
          targetObjectId: 'main.empleados',
          targetSchema: 'main',
          targetTable: 'empleados',
          targetColumns: ['id'],
          isNullable: true,
          onDelete: 'SET NULL',
          onUpdate: 'NO ACTION',
        },
      ],
      indexes: [],
    },
    {
      id: 'main.pedidos',
      schema: 'main',
      name: 'pedidos',
      kind: 'table',
      columns: [
        col(0, 'id', 'INTEGER', { isPrimaryKey: true }),
        col(1, 'numero_comprobante', 'TEXT', { isUnique: true }),
        col(2, 'cliente_id', 'INTEGER', { isForeignKey: true }),
        col(3, 'direccion_envio_id', 'INTEGER', { isForeignKey: true, isNullable: true }),
        col(4, 'direccion_facturacion_id', 'INTEGER', { isForeignKey: true }),
        col(5, 'vendedor_id', 'INTEGER', { isForeignKey: true, isNullable: true }),
        col(6, 'fecha_emision', 'TEXT'),
        col(7, 'moneda', 'TEXT', { defaultValue: "'ARS'" }),
        col(8, 'subtotal', 'REAL'),
        col(9, 'impuestos', 'REAL'),
        col(10, 'descuento', 'REAL', { isNullable: true }),
        col(11, 'total', 'REAL'),
        col(12, 'estado', 'TEXT'),
        col(13, 'observaciones', 'TEXT', { isNullable: true }),
      ],
      foreignKeys: [
        {
          name: 'fk_pedidos_cliente',
          sourceObjectId: 'main.pedidos',
          sourceSchema: 'main',
          sourceTable: 'pedidos',
          sourceColumns: ['cliente_id'],
          targetObjectId: 'main.clientes',
          targetSchema: 'main',
          targetTable: 'clientes',
          targetColumns: ['id'],
          isNullable: false,
          onDelete: 'RESTRICT',
          onUpdate: 'NO ACTION',
        },
        {
          name: 'fk_pedidos_envio',
          sourceObjectId: 'main.pedidos',
          sourceSchema: 'main',
          sourceTable: 'pedidos',
          sourceColumns: ['direccion_envio_id'],
          targetObjectId: 'main.direcciones',
          targetSchema: 'main',
          targetTable: 'direcciones',
          targetColumns: ['id'],
          isNullable: true,
          onDelete: 'SET NULL',
          onUpdate: 'NO ACTION',
        },
        {
          name: 'fk_pedidos_facturacion',
          sourceObjectId: 'main.pedidos',
          sourceSchema: 'main',
          sourceTable: 'pedidos',
          sourceColumns: ['direccion_facturacion_id'],
          targetObjectId: 'main.direcciones',
          targetSchema: 'main',
          targetTable: 'direcciones',
          targetColumns: ['id'],
          isNullable: false,
          onDelete: 'RESTRICT',
          onUpdate: 'NO ACTION',
        },
        {
          name: 'fk_pedidos_vendedor',
          sourceObjectId: 'main.pedidos',
          sourceSchema: 'main',
          sourceTable: 'pedidos',
          sourceColumns: ['vendedor_id'],
          targetObjectId: 'main.empleados',
          targetSchema: 'main',
          targetTable: 'empleados',
          targetColumns: ['id'],
          isNullable: true,
          onDelete: 'SET NULL',
          onUpdate: 'NO ACTION',
        },
      ],
      indexes: [
        { name: 'idx_pedidos_fecha', columns: ['fecha_emision'], isUnique: false, isPrimaryKey: false },
      ],
    },
    {
      id: 'main.detalle_pedido',
      schema: 'main',
      name: 'detalle_pedido',
      kind: 'table',
      columns: [
        col(0, 'pedido_id', 'INTEGER', { isPrimaryKey: true, primaryKeyOrdinal: 1, isForeignKey: true }),
        col(1, 'linea_nro', 'INTEGER', { isPrimaryKey: true, primaryKeyOrdinal: 2 }),
        col(2, 'sku', 'TEXT'),
        col(3, 'cantidad', 'INTEGER'),
        col(4, 'precio_unitario', 'REAL'),
      ],
      foreignKeys: [
        {
          name: 'fk_detalle_pedido',
          sourceObjectId: 'main.detalle_pedido',
          sourceSchema: 'main',
          sourceTable: 'detalle_pedido',
          sourceColumns: ['pedido_id'],
          targetObjectId: 'main.pedidos',
          targetSchema: 'main',
          targetTable: 'pedidos',
          targetColumns: ['id'],
          isNullable: false,
          onDelete: 'CASCADE',
          onUpdate: 'NO ACTION',
        },
      ],
      indexes: [],
    },
    {
      id: 'main.v_resumen_ventas',
      schema: 'main',
      name: 'v_resumen_ventas',
      kind: 'view',
      columns: [
        col(0, 'cliente_id', 'INTEGER', { isNullable: true }),
        col(1, 'razon_social', 'TEXT', { isNullable: true }),
        col(2, 'cantidad_pedidos', 'INTEGER', { isNullable: true }),
        col(3, 'total_facturado', 'REAL', { isNullable: true }),
      ],
      foreignKeys: [],
      indexes: [],
      viewSql:
        'CREATE VIEW v_resumen_ventas AS SELECT c.id AS cliente_id, c.razon_social, COUNT(p.id) AS cantidad_pedidos, SUM(p.total) AS total_facturado FROM clientes c LEFT JOIN pedidos p ON p.cliente_id = c.id GROUP BY c.id;',
    },
    {
      id: 'main.sin_claves',
      schema: 'main',
      name: 'auditoria_raw',
      kind: 'table',
      columns: [
        col(0, 'evento', 'TEXT', { isNullable: true }),
        col(1, 'payload', 'TEXT', { isNullable: true }),
      ],
      foreignKeys: [],
      indexes: [],
    },
  ];

  return {
    name: 'ventas.sqlite',
    engine: 'sqlite',
    sourceLabel: MOCK_PATHS.ventas,
    schemaVersion: '12',
    loadedAtUtc: '2026-12-24T13:15:00Z',
    objects: objetos,
    warnings: [
      {
        code: 'BROKEN_VIEW',
        message: "No se pudieron inspeccionar las columnas de la vista 'v_legacy_reporte'. Puede referenciar objetos inexistentes.",
        objectId: 'main.v_legacy_reporte',
      },
    ],
  };
}

export function createBenchmark100FixtureSchema(): DatabaseSchema {
  const objects: SchemaObject[] = [];

  for (let i = 0; i < 100; i++) {
    const padded = String(i).padStart(3, '0');
    const name = `table_${padded}`;
    const id = `main.${name}`;
    const columns: ColumnSchema[] = [
      col(0, 'id', 'INTEGER', { isPrimaryKey: true }),
      col(1, 'code', 'TEXT', { isUnique: true }),
      col(2, 'name', 'TEXT'),
      col(3, 'status', 'TEXT', { defaultValue: "'active'" }),
      col(4, 'amount', 'REAL', { isNullable: true }),
      col(5, 'created_at', 'TEXT'),
    ];
    const foreignKeys: ForeignKeyRelation[] = [];

    if (i > 0) {
      const prevName = `table_${String(i - 1).padStart(3, '0')}`;
      columns.push(col(columns.length, 'parent_id', 'INTEGER', { isForeignKey: true }));
      foreignKeys.push({
        name: `fk_${name}_0`,
        sourceObjectId: id,
        sourceSchema: 'main',
        sourceTable: name,
        sourceColumns: ['parent_id'],
        targetObjectId: `main.${prevName}`,
        targetSchema: 'main',
        targetTable: prevName,
        targetColumns: ['id'],
        isNullable: false,
        onDelete: 'NO ACTION',
        onUpdate: 'NO ACTION',
      });
    }

    if (i > 5 && i % 5 === 0) {
      columns.push(col(columns.length, 'hub_id', 'INTEGER', { isForeignKey: true, isNullable: true }));
      foreignKeys.push({
        name: `fk_${name}_1`,
        sourceObjectId: id,
        sourceSchema: 'main',
        sourceTable: name,
        sourceColumns: ['hub_id'],
        targetObjectId: 'main.table_000',
        targetSchema: 'main',
        targetTable: 'table_000',
        targetColumns: ['id'],
        isNullable: true,
        onDelete: 'SET NULL',
        onUpdate: 'NO ACTION',
      });
    }

    objects.push({
      id,
      schema: 'main',
      name,
      kind: 'table',
      columns,
      foreignKeys,
      indexes: [
        { name: `idx_${name}_status`, columns: ['status'], isUnique: false, isPrimaryKey: false },
      ],
    });
  }

  for (let v = 0; v < 10; v++) {
    const padded = String(v).padStart(2, '0');
    const sourceTable = `table_${String(v * 10).padStart(3, '0')}`;
    objects.push({
      id: `main.view_${padded}`,
      schema: 'main',
      name: `view_${padded}`,
      kind: 'view',
      columns: [
        col(0, 'id', 'INTEGER', { isNullable: true }),
        col(1, 'code', 'TEXT', { isNullable: true }),
        col(2, 'name', 'TEXT', { isNullable: true }),
      ],
      foreignKeys: [],
      indexes: [],
      viewSql: `CREATE VIEW view_${padded} AS SELECT id, code, name FROM ${sourceTable};`,
    });
  }

  return {
    name: 'benchmark_100.sqlite',
    engine: 'sqlite',
    sourceLabel: MOCK_PATHS.benchmark100,
    schemaVersion: '100',
    loadedAtUtc: '2026-12-24T13:15:00Z',
    objects,
    warnings: [],
  };
}

export function createXssFixtureSchema(): DatabaseSchema {
  const maliciousTable = '<img src=x onerror="window.__xssTriggered=true">';
  const maliciousColumn = '<script>window.__xssTriggered=true</script>';

  return {
    name: 'seguridad_xss.sqlite',
    engine: 'sqlite',
    sourceLabel: MOCK_PATHS.xss,
    schemaVersion: '1',
    loadedAtUtc: '2026-12-24T13:15:00Z',
    objects: [
      {
        id: `main.${maliciousTable}`,
        schema: 'main',
        name: maliciousTable,
        kind: 'table',
        columns: [
          col(0, 'id', 'INTEGER', { isPrimaryKey: true }),
          col(1, maliciousColumn, 'TEXT', { isNullable: true }),
        ],
        foreignKeys: [],
        indexes: [],
      },
      {
        id: 'main.v_xss',
        schema: 'main',
        name: 'v_xss',
        kind: 'view',
        columns: [col(0, 'id', 'INTEGER', { isNullable: true })],
        foreignKeys: [],
        indexes: [],
        viewSql: '<svg onload="window.__xssTriggered=true"></svg>',
      },
    ],
    warnings: [],
  };
}
