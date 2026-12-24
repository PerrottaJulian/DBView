using System.Diagnostics;
using System.Security.Cryptography;
using DbView.Core.Bridge;
using DbView.Core.Schema;
using Microsoft.Data.Sqlite;
using Xunit;
using Xunit.Abstractions;

namespace DbView.Providers.Sqlite.Tests;

public sealed class SqliteSchemaProviderTests(ITestOutputHelper output) : IDisposable
{
    private readonly List<string> _tempFiles = [];
    private readonly SqliteSchemaProvider _provider = new();

    public void Dispose()
    {
        SqliteConnection.ClearAllPools();

        foreach (var file in _tempFiles)
        {
            TryDelete(file);
            TryDelete($"{file}-wal");
            TryDelete($"{file}-shm");
        }
    }

    [Fact]
    public async Task ReadSchemaAsync_RichSchema_MapsTablesViewsKeysRelationsAndIndexes()
    {
        var dbPath = CreateDatabase(
            """
            CREATE TABLE customers (
                id INTEGER PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                full_name TEXT NOT NULL DEFAULT 'Anon',
                display_label TEXT GENERATED ALWAYS AS (full_name || ' <' || email || '>') VIRTUAL
            );

            CREATE TABLE employees (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                manager_id INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL
            );

            CREATE TABLE orders (
                id INTEGER PRIMARY KEY,
                customer_id INTEGER NOT NULL REFERENCES customers ON DELETE CASCADE,
                created_by INTEGER NULL REFERENCES employees(id),
                approved_by INTEGER NULL REFERENCES employees(id),
                code TEXT NOT NULL,
                tenant_id INTEGER NOT NULL,
                UNIQUE (tenant_id, code)
            );

            CREATE TABLE order_items (
                tenant_id INTEGER NOT NULL,
                order_code TEXT NOT NULL,
                line_no INTEGER NOT NULL,
                sku TEXT NOT NULL,
                PRIMARY KEY (tenant_id, order_code, line_no),
                FOREIGN KEY (tenant_id, order_code) REFERENCES orders(tenant_id, code) ON DELETE CASCADE ON UPDATE RESTRICT
            );

            CREATE INDEX idx_orders_created_by ON orders(created_by);

            CREATE VIEW v_customer_orders AS
                SELECT c.id AS customer_id, c.email, o.id AS order_id
                FROM customers c
                JOIN orders o ON o.customer_id = c.id;
            """);

        var schema = await _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), CancellationToken.None);

        Assert.Equal(DatabaseEngines.Sqlite, schema.Engine);
        Assert.Equal(Path.GetFileName(dbPath), schema.Name);
        Assert.Equal(5, schema.Objects.Count);
        Assert.Empty(schema.Warnings);

        var customers = Assert.Single(schema.Objects, o => o.Name == "customers");
        Assert.Equal(SchemaObjectKind.Table, customers.Kind);
        Assert.Equal(4, customers.Columns.Count);
        Assert.True(customers.Columns.Single(c => c.Name == "id").IsPrimaryKey);
        Assert.False(customers.Columns.Single(c => c.Name == "id").IsNullable);
        Assert.True(customers.Columns.Single(c => c.Name == "email").IsUnique);
        Assert.Equal("'Anon'", customers.Columns.Single(c => c.Name == "full_name").DefaultValue);
        Assert.Contains(customers.Columns, c => c.Name == "display_label");

        var employees = Assert.Single(schema.Objects, o => o.Name == "employees");
        var selfFk = Assert.Single(employees.ForeignKeys);
        Assert.Equal("main.employees", selfFk.TargetObjectId);
        Assert.Equal(["manager_id"], selfFk.SourceColumns);
        Assert.Equal(["id"], selfFk.TargetColumns);
        Assert.True(selfFk.IsNullable);
        Assert.Equal("SET NULL", selfFk.OnDelete);

        var orders = Assert.Single(schema.Objects, o => o.Name == "orders");
        Assert.Equal(3, orders.ForeignKeys.Count);

        var implicitFk = Assert.Single(orders.ForeignKeys, fk => fk.TargetTable == "customers");
        Assert.Equal(["customer_id"], implicitFk.SourceColumns);
        Assert.Equal(["id"], implicitFk.TargetColumns);
        Assert.False(implicitFk.IsNullable);
        Assert.Equal("CASCADE", implicitFk.OnDelete);

        Assert.Equal(2, orders.ForeignKeys.Count(fk => fk.TargetTable == "employees"));
        Assert.Contains(orders.Indexes, idx => idx.Name == "idx_orders_created_by" && !idx.IsUnique);
        Assert.Contains(orders.Indexes, idx => idx.IsUnique && idx.Columns.Count == 2);

        var items = Assert.Single(schema.Objects, o => o.Name == "order_items");
        Assert.Equal([1, 2, 3], items.Columns.Where(c => c.IsPrimaryKey).OrderBy(c => c.PrimaryKeyOrdinal).Select(c => c.PrimaryKeyOrdinal!.Value));
        var compositeFk = Assert.Single(items.ForeignKeys);
        Assert.Equal(["tenant_id", "order_code"], compositeFk.SourceColumns);
        Assert.Equal(["tenant_id", "code"], compositeFk.TargetColumns);
        Assert.Equal("CASCADE", compositeFk.OnDelete);
        Assert.Equal("RESTRICT", compositeFk.OnUpdate);

        var view = Assert.Single(schema.Objects, o => o.Name == "v_customer_orders");
        Assert.Equal(SchemaObjectKind.View, view.Kind);
        Assert.NotNull(view.ViewSql);
        Assert.Contains("CREATE VIEW v_customer_orders", view.ViewSql, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(3, view.Columns.Count);
    }

    [Fact]
    public async Task ReadSchemaAsync_SpecialAndMaliciousIdentifiers_ReadsSafelyWithoutInjection()
    {
        var dbPath = CreateDatabase(
            """
            CREATE TABLE users (id INTEGER PRIMARY KEY);
            CREATE TABLE "evil'; DROP TABLE users; --" (
                id INTEGER PRIMARY KEY,
                "user id" INTEGER REFERENCES users(id)
            );
            """);

        var schema = await _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), CancellationToken.None);

        Assert.Equal(2, schema.Objects.Count);
        Assert.Contains(schema.Objects, o => o.Name == "users");
        var weirdTable = Assert.Single(schema.Objects, o => o.Name == "evil'; DROP TABLE users; --");
        Assert.Contains(weirdTable.Columns, c => c.Name == "user id" && c.IsForeignKey);
    }

    [Fact]
    public async Task ReadSchemaAsync_BrokenView_EmitsWarningAndContinues()
    {
        var dbPath = CreateDatabase(
            """
            CREATE TABLE temp_source (id INTEGER PRIMARY KEY, name TEXT);
            CREATE TABLE valid_table (id INTEGER PRIMARY KEY);
            CREATE VIEW v_broken AS SELECT id, name FROM temp_source;
            DROP TABLE temp_source;
            """);

        var schema = await _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), CancellationToken.None);

        Assert.Equal(2, schema.Objects.Count);
        var brokenView = Assert.Single(schema.Objects, o => o.Name == "v_broken");
        Assert.Equal(SchemaObjectKind.View, brokenView.Kind);
        Assert.Empty(brokenView.Columns);
        Assert.Contains("v_broken", brokenView.ViewSql, StringComparison.OrdinalIgnoreCase);
        Assert.Contains(schema.Warnings, w => w.Code == "BROKEN_VIEW" && w.ObjectId == "main.v_broken");
    }

    [Fact]
    public async Task ReadSchemaAsync_EmptyZeroByteFile_ReturnsEmptySchema()
    {
        var dbPath = RegisterTempPath(".sqlite");
        await File.WriteAllBytesAsync(dbPath, []);

        var schema = await _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), CancellationToken.None);

        Assert.Empty(schema.Objects);
        Assert.Empty(schema.Warnings);
    }

    [Fact]
    public async Task ReadSchemaAsync_CorruptNonSqliteFile_ThrowsInvalidDatabaseFile()
    {
        var dbPath = RegisterTempPath(".sqlite");
        await File.WriteAllTextAsync(dbPath, "this is definitely not a sqlite database file");

        var ex = await Assert.ThrowsAsync<SchemaProviderException>(() =>
            _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), CancellationToken.None));

        Assert.Equal(BridgeErrorCodes.InvalidDatabaseFile, ex.ErrorCode);
    }

    [Fact]
    public async Task ReadSchemaAsync_MissingFile_ThrowsFileNotFound()
    {
        var missingPath = Path.Combine(Path.GetTempPath(), $"dbview-missing-{Guid.NewGuid():N}.sqlite");

        var ex = await Assert.ThrowsAsync<SchemaProviderException>(() =>
            _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, missingPath), CancellationToken.None));

        Assert.Equal(BridgeErrorCodes.FileNotFound, ex.ErrorCode);
    }

    [Fact]
    public async Task ReadSchemaAsync_DoesNotModifyDatabaseBytes()
    {
        var dbPath = CreateDatabase("CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT NOT NULL);");
        var hashBefore = await ComputeSha256Async(dbPath);
        var lengthBefore = new FileInfo(dbPath).Length;

        _ = await _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), CancellationToken.None);

        var hashAfter = await ComputeSha256Async(dbPath);
        var lengthAfter = new FileInfo(dbPath).Length;
        Assert.Equal(lengthBefore, lengthAfter);
        Assert.Equal(hashBefore, hashAfter);
    }

    [Fact]
    public async Task ReadSchemaAsync_CancelledToken_ThrowsOperationCanceledException()
    {
        var dbPath = CreateDatabase("CREATE TABLE items (id INTEGER PRIMARY KEY);");
        using var cts = new CancellationTokenSource();
        cts.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), cts.Token));
    }

    [Fact]
    public async Task ReadSchemaAsync_Synthetic100TableFixture_ReadsAccuratelyAndFast()
    {
        var statements = new List<string>(120);
        for (var i = 0; i < 100; i++)
        {
            var fkClause = i == 0
                ? string.Empty
                : $", parent_id INTEGER NOT NULL REFERENCES table_{i - 1:D3}(id)";
            var hubFkClause = i > 5 && i % 5 == 0
                ? ", hub_id INTEGER NULL REFERENCES table_000(id)"
                : string.Empty;

            statements.Add(
                $"""
                CREATE TABLE table_{i:D3} (
                    id INTEGER PRIMARY KEY,
                    code TEXT NOT NULL UNIQUE,
                    name TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'active',
                    amount REAL NULL,
                    created_at TEXT NOT NULL
                    {fkClause}
                    {hubFkClause}
                );
                CREATE INDEX idx_table_{i:D3}_status ON table_{i:D3}(status);
                """);
        }

        for (var v = 0; v < 10; v++)
        {
            statements.Add(
                $"CREATE VIEW view_{v:D2} AS SELECT id, code, name FROM table_{v * 10:D3};");
        }

        var dbPath = CreateDatabase(string.Join('\n', statements));

        var stopwatch = Stopwatch.StartNew();
        var schema = await _provider.ReadSchemaAsync(new SchemaConnectionTarget(DatabaseEngines.Sqlite, dbPath), CancellationToken.None);
        stopwatch.Stop();

        output.WriteLine($"SQLite 100-table + 10-view schema read completed in {stopwatch.ElapsedMilliseconds} ms.");

        Assert.Equal(110, schema.Objects.Count);
        Assert.Equal(100, schema.Objects.Count(o => o.Kind == SchemaObjectKind.Table));
        Assert.Equal(10, schema.Objects.Count(o => o.Kind == SchemaObjectKind.View));
        Assert.Empty(schema.Warnings);

        var totalForeignKeys = schema.Objects.Sum(o => o.ForeignKeys.Count);
        // 99 chain FKs + 18 hub FKs (i = 10, 15, ..., 95)
        Assert.Equal(117, totalForeignKeys);
        Assert.True(stopwatch.Elapsed < TimeSpan.FromSeconds(5), $"Expected < 5000 ms, took {stopwatch.ElapsedMilliseconds} ms.");
    }

    private string CreateDatabase(string ddlSql)
    {
        var dbPath = RegisterTempPath(".sqlite");
        var connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = dbPath,
            Mode = SqliteOpenMode.ReadWriteCreate,
            Pooling = false,
        }.ToString();

        using var connection = new SqliteConnection(connectionString);
        connection.Open();

        using var command = connection.CreateCommand();
        command.CommandText = ddlSql;
        command.ExecuteNonQuery();

        return dbPath;
    }

    private string RegisterTempPath(string extension)
    {
        var path = Path.Combine(Path.GetTempPath(), $"dbview-test-{Guid.NewGuid():N}{extension}");
        _tempFiles.Add(path);
        return path;
    }

    private static async Task<byte[]> ComputeSha256Async(string filePath)
    {
        await using var stream = File.OpenRead(filePath);
        return await SHA256.HashDataAsync(stream);
    }

    private static void TryDelete(string path)
    {
        try
        {
            if (File.Exists(path))
            {
                File.Delete(path);
            }
        }
        catch (IOException)
        {
            // Ignore cleanup lock races in temp directory.
        }
    }
}
