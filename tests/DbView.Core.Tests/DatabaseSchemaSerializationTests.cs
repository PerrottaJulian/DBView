using System.Text.Json;
using DbView.Core.Bridge;
using DbView.Core.Connections;
using DbView.Core.Schema;
using Xunit;

namespace DbView.Core.Tests;

public sealed class DatabaseSchemaSerializationTests
{
    [Fact]
    public void DatabaseSchema_RoundTripsWithCamelCaseEnumsAndNullOmission()
    {
        var schema = new DatabaseSchema(
            Name: "sales.sqlite",
            Engine: DatabaseEngines.Sqlite,
            SourceLabel: @"C:\data\sales.sqlite",
            SchemaVersion: "4",
            LoadedAtUtc: new DateTimeOffset(2026, 12, 24, 15, 0, 0, TimeSpan.Zero),
            Objects:
            [
                new SchemaObject(
                    Id: "main.orders",
                    Schema: "main",
                    Name: "orders",
                    Kind: SchemaObjectKind.Table,
                    Columns:
                    [
                        new ColumnSchema("id", "INTEGER", IsNullable: false, IsPrimaryKey: true, PrimaryKeyOrdinal: 1, IsForeignKey: false, IsUnique: false, Ordinal: 0),
                        new ColumnSchema("customer_id", "INTEGER", IsNullable: true, IsPrimaryKey: false, PrimaryKeyOrdinal: null, IsForeignKey: true, IsUnique: false, Ordinal: 1, DefaultValue: "NULL"),
                    ],
                    ForeignKeys:
                    [
                        new ForeignKeyRelation(
                            Name: "fk_orders_0",
                            SourceObjectId: "main.orders",
                            SourceSchema: "main",
                            SourceTable: "orders",
                            SourceColumns: ["customer_id"],
                            TargetObjectId: "main.customers",
                            TargetSchema: "main",
                            TargetTable: "customers",
                            TargetColumns: ["id"],
                            IsNullable: true,
                            OnDelete: "SET NULL",
                            OnUpdate: "NO ACTION"),
                    ],
                    Indexes:
                    [
                        new IndexSchema("idx_orders_customer", ["customer_id"], IsUnique: false, IsPrimaryKey: false),
                    ]),
                new SchemaObject(
                    Id: "main.v_orders",
                    Schema: "main",
                    Name: "v_orders",
                    Kind: SchemaObjectKind.View,
                    Columns:
                    [
                        new ColumnSchema("id", "INTEGER", IsNullable: true, IsPrimaryKey: false, PrimaryKeyOrdinal: null, IsForeignKey: false, IsUnique: false, Ordinal: 0),
                    ],
                    ForeignKeys: [],
                    Indexes: [],
                    ViewSql: "CREATE VIEW v_orders AS SELECT id FROM orders"),
            ],
            Warnings:
            [
                new SchemaWarning("BROKEN_VIEW", "Vista con advertencia", "main.v_broken"),
            ]);

        var json = JsonSerializer.Serialize(schema, BridgeJsonOptions.Default);

        Assert.Contains("\"kind\":\"table\"", json, StringComparison.Ordinal);
        Assert.Contains("\"kind\":\"view\"", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"comment\":null", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"viewSql\":null", json, StringComparison.Ordinal);

        var roundTripped = JsonSerializer.Deserialize<DatabaseSchema>(json, BridgeJsonOptions.Default);
        Assert.NotNull(roundTripped);
        Assert.Equal("sales.sqlite", roundTripped!.Name);
        Assert.Equal(2, roundTripped.Objects.Count);
        Assert.Equal(SchemaObjectKind.Table, roundTripped.Objects[0].Kind);
        Assert.Equal(SchemaObjectKind.View, roundTripped.Objects[1].Kind);
        Assert.Equal("CREATE VIEW v_orders AS SELECT id FROM orders", roundTripped.Objects[1].ViewSql);
        Assert.Single(roundTripped.Warnings);
    }

    [Fact]
    public void SqliteOpenedPayload_SerializesInsideBridgeEnvelope()
    {
        var schema = new DatabaseSchema(
            "demo.db",
            DatabaseEngines.Sqlite,
            @"C:\data\demo.db",
            SchemaVersion: null,
            LoadedAtUtc: DateTimeOffset.UtcNow,
            Objects: [],
            Warnings: []);
        var recent = new RecentConnectionEntry("abc123", "demo.db", DatabaseEngines.Sqlite, @"C:\data\demo.db", DateTimeOffset.UtcNow);
        var result = BridgeCommandResult.Success(BridgeMessageTypes.SqliteOpened, new SqliteOpenedPayload(schema, recent));

        Assert.True(result.IsSuccess);
        Assert.Equal(BridgeMessageTypes.SqliteOpened, result.ResponseType);
        Assert.NotNull(result.Payload);

        var deserialized = result.Payload!.Value.Deserialize<SqliteOpenedPayload>(BridgeJsonOptions.Default);
        Assert.NotNull(deserialized);
        Assert.Equal("demo.db", deserialized!.Schema.Name);
        Assert.Equal("abc123", deserialized.RecentEntry?.Id);
    }
}
