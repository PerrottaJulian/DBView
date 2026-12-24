using DbView.Core.Bridge;
using DbView.Core.Schema;
using Microsoft.Data.Sqlite;

namespace DbView.Providers.Sqlite;

/// <summary>
/// Reads SQLite schema metadata (tables, views, columns, primary/foreign keys, indexes and view SQL)
/// in strictly read-only mode using parameterized table-valued pragma functions.
/// </summary>
public sealed class SqliteSchemaProvider : ISchemaProvider
{
    private const string DefaultSchemaName = "main";
    private const string SqliteHeaderText = "SQLite format 3\0";

    private const string QuerySchemaVersionSql = "PRAGMA schema_version;";
    private const string QueryOnlySql = "PRAGMA query_only = ON;";

    private const string QueryCatalogSql = """
        SELECT type, name, sql
        FROM sqlite_schema
        WHERE type IN ('table', 'view')
          AND name NOT LIKE 'sqlite_%'
        ORDER BY CASE WHEN type = 'table' THEN 0 ELSE 1 END, name COLLATE NOCASE;
        """;

    private const string QueryTableColumnsSql = """
        SELECT cid, name, type, "notnull", dflt_value, pk, hidden
        FROM pragma_table_xinfo(@objectName)
        ORDER BY cid;
        """;

    private const string QueryIndexListSql = """
        SELECT name, "unique", origin
        FROM pragma_index_list(@tableName)
        ORDER BY seq;
        """;

    private const string QueryIndexColumnsSql = """
        SELECT seqno, name, cid, key
        FROM pragma_index_xinfo(@indexName)
        WHERE key = 1
        ORDER BY seqno;
        """;

    private const string QueryForeignKeysSql = """
        SELECT id, seq, "table", "from", "to", on_update, on_delete
        FROM pragma_foreign_key_list(@tableName)
        ORDER BY id, seq;
        """;

    private static ReadOnlySpan<byte> SqliteHeaderBytes => "SQLite format 3\0"u8;

    public string Engine => DatabaseEngines.Sqlite;

    public async Task<DatabaseSchema> ReadSchemaAsync(
        SchemaConnectionTarget target,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(target);
        cancellationToken.ThrowIfCancellationRequested();

        if (!string.Equals(target.Engine, DatabaseEngines.Sqlite, StringComparison.Ordinal))
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.InvalidPayload,
                "El proveedor SQLite no es compatible con el motor solicitado.");
        }

        var fullPath = ValidateAndNormalizePath(target.DataSource);
        await VerifySqliteHeaderAsync(fullPath, cancellationToken).ConfigureAwait(false);

        var connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = fullPath,
            Mode = SqliteOpenMode.ReadOnly,
            Pooling = false,
        }.ToString();

        try
        {
            await using var connection = new SqliteConnection(connectionString);
            await connection.OpenAsync(cancellationToken).ConfigureAwait(false);

            await ExecuteNonQueryAsync(connection, QueryOnlySql, cancellationToken).ConfigureAwait(false);

            var schemaVersion = await ReadSchemaVersionAsync(connection, cancellationToken).ConfigureAwait(false);
            var catalog = await ReadCatalogAsync(connection, cancellationToken).ConfigureAwait(false);

            var warnings = new List<SchemaWarning>();
            var builders = new List<ObjectBuilder>(catalog.Count);
            var tablesByName = new Dictionary<string, ObjectBuilder>(StringComparer.OrdinalIgnoreCase);

            foreach (var entry in catalog)
            {
                cancellationToken.ThrowIfCancellationRequested();

                var kind = string.Equals(entry.Type, "view", StringComparison.OrdinalIgnoreCase)
                    ? SchemaObjectKind.View
                    : SchemaObjectKind.Table;
                var objectId = BuildObjectId(entry.Name);

                var columns = await ReadColumnsAsync(connection, entry.Name, objectId, kind, warnings, cancellationToken)
                    .ConfigureAwait(false);

                var indexes = kind == SchemaObjectKind.Table
                    ? await ReadIndexesAsync(connection, entry.Name, cancellationToken).ConfigureAwait(false)
                    : [];

                var uniqueSingleColumns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var index in indexes)
                {
                    if (index.IsUnique && index.Columns.Count == 1 && !string.Equals(index.Columns[0], "<expresión>", StringComparison.Ordinal))
                    {
                        uniqueSingleColumns.Add(index.Columns[0]);
                    }
                }

                var builder = new ObjectBuilder(
                    Id: objectId,
                    Name: entry.Name,
                    Kind: kind,
                    ViewSql: kind == SchemaObjectKind.View ? entry.Sql : null,
                    Columns: columns,
                    Indexes: indexes,
                    UniqueSingleColumns: uniqueSingleColumns,
                    ForeignKeys: []);

                builders.Add(builder);

                if (kind == SchemaObjectKind.Table)
                {
                    tablesByName[entry.Name] = builder;
                }
            }

            foreach (var builder in builders)
            {
                cancellationToken.ThrowIfCancellationRequested();

                if (builder.Kind != SchemaObjectKind.Table)
                {
                    continue;
                }

                await ReadForeignKeysAsync(connection, builder, tablesByName, warnings, cancellationToken)
                    .ConfigureAwait(false);
            }

            var objects = builders
                .Select(b => b.Build())
                .ToArray();

            return new DatabaseSchema(
                Name: Path.GetFileName(fullPath),
                Engine: DatabaseEngines.Sqlite,
                SourceLabel: fullPath,
                SchemaVersion: schemaVersion,
                LoadedAtUtc: DateTimeOffset.UtcNow,
                Objects: objects,
                Warnings: warnings);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (SchemaProviderException)
        {
            throw;
        }
        catch (SqliteException ex)
        {
            throw TranslateSqliteException(ex);
        }
        catch (UnauthorizedAccessException ex)
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.AccessDenied,
                "No tenés permisos para leer el archivo SQLite seleccionado. Verificá los permisos e intentá nuevamente.",
                ex);
        }
        catch (IOException ex)
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.InvalidDatabaseFile,
                "No se pudo acceder al archivo SQLite. Verificá que no esté siendo usado de forma exclusiva por otro programa.",
                ex);
        }
    }

    private static string ValidateAndNormalizePath(string dataSource)
    {
        if (string.IsNullOrWhiteSpace(dataSource))
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.FileNotFound,
                "No se indicó la ruta del archivo SQLite.");
        }

        string fullPath;
        try
        {
            fullPath = Path.GetFullPath(dataSource);
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException)
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.FileNotFound,
                "La ruta del archivo SQLite no es válida.",
                ex);
        }

        if (!File.Exists(fullPath))
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.FileNotFound,
                "No se encontró el archivo SQLite en la ruta indicada. Verificá que siga existiendo.");
        }

        return fullPath;
    }

    private static async Task VerifySqliteHeaderAsync(string fullPath, CancellationToken cancellationToken)
    {
        try
        {
            await using var stream = new FileStream(
                fullPath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.ReadWrite,
                bufferSize: 16,
                useAsync: true);

            if (stream.Length == 0)
            {
                return;
            }

            if (stream.Length < SqliteHeaderText.Length)
            {
                throw CreateInvalidDatabaseException();
            }

            var buffer = new byte[SqliteHeaderBytes.Length];
            var totalRead = 0;
            while (totalRead < buffer.Length)
            {
                var read = await stream.ReadAsync(buffer.AsMemory(totalRead), cancellationToken).ConfigureAwait(false);
                if (read == 0)
                {
                    throw CreateInvalidDatabaseException();
                }

                totalRead += read;
            }

            if (!buffer.AsSpan().SequenceEqual(SqliteHeaderBytes))
            {
                throw CreateInvalidDatabaseException();
            }
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (SchemaProviderException)
        {
            throw;
        }
        catch (UnauthorizedAccessException ex)
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.AccessDenied,
                "No tenés permisos para leer el archivo SQLite seleccionado.",
                ex);
        }
        catch (IOException ex)
        {
            throw new SchemaProviderException(
                BridgeErrorCodes.InvalidDatabaseFile,
                "No se pudo leer el archivo SQLite. Verificá que no esté bloqueado por otro programa.",
                ex);
        }
    }

    private static async Task ExecuteNonQueryAsync(
        SqliteConnection connection,
        string sql,
        CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = sql;
        await command.ExecuteNonQueryAsync(cancellationToken).ConfigureAwait(false);
    }

    private static async Task<string?> ReadSchemaVersionAsync(
        SqliteConnection connection,
        CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = QuerySchemaVersionSql;
        var result = await command.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false);
        return result is null or DBNull ? null : Convert.ToString(result, System.Globalization.CultureInfo.InvariantCulture);
    }

    private static async Task<List<CatalogEntry>> ReadCatalogAsync(
        SqliteConnection connection,
        CancellationToken cancellationToken)
    {
        var entries = new List<CatalogEntry>();

        await using var command = connection.CreateCommand();
        command.CommandText = QueryCatalogSql;

        await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
        while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
        {
            var type = reader.GetString(0);
            var name = reader.GetString(1);
            var sql = reader.IsDBNull(2) ? null : reader.GetString(2);
            entries.Add(new CatalogEntry(type, name, sql));
        }

        return entries;
    }

    private static async Task<List<RawColumn>> ReadColumnsAsync(
        SqliteConnection connection,
        string objectName,
        string objectId,
        SchemaObjectKind kind,
        List<SchemaWarning> warnings,
        CancellationToken cancellationToken)
    {
        var columns = new List<RawColumn>();

        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = QueryTableColumnsSql;
            command.Parameters.AddWithValue("@objectName", objectName);

            await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
            while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
            {
                var hidden = reader.GetInt32(6);
                if (hidden == 1)
                {
                    continue;
                }

                var ordinal = reader.GetInt32(0);
                var name = reader.GetString(1);
                var dataType = reader.IsDBNull(2) ? string.Empty : reader.GetString(2);
                var notNull = reader.GetInt32(3) != 0;
                var defaultValue = reader.IsDBNull(4) ? null : reader.GetString(4);
                var pkOrdinal = reader.GetInt32(5);
                var isPrimaryKey = pkOrdinal > 0;
                var isNullable = !notNull && !isPrimaryKey;

                columns.Add(new RawColumn(
                    Name: name,
                    DataType: dataType,
                    IsNullable: isNullable,
                    IsPrimaryKey: isPrimaryKey,
                    PrimaryKeyOrdinal: isPrimaryKey ? pkOrdinal : null,
                    Ordinal: ordinal,
                    DefaultValue: defaultValue));
            }
        }
        catch (SqliteException) when (kind == SchemaObjectKind.View)
        {
            warnings.Add(new SchemaWarning(
                Code: "BROKEN_VIEW",
                Message: $"No se pudieron inspeccionar las columnas de la vista '{objectName}'. Puede referenciar objetos inexistentes o modificados.",
                ObjectId: objectId));
        }

        return columns;
    }

    private static async Task<List<IndexSchema>> ReadIndexesAsync(
        SqliteConnection connection,
        string tableName,
        CancellationToken cancellationToken)
    {
        var indexHeaders = new List<(string Name, bool IsUnique, bool IsPrimaryKey)>();

        await using (var listCommand = connection.CreateCommand())
        {
            listCommand.CommandText = QueryIndexListSql;
            listCommand.Parameters.AddWithValue("@tableName", tableName);

            await using var reader = await listCommand.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
            while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
            {
                var indexName = reader.GetString(0);
                var isUnique = reader.GetInt32(1) != 0;
                var origin = reader.IsDBNull(2) ? string.Empty : reader.GetString(2);
                var isPrimaryKey = string.Equals(origin, "pk", StringComparison.OrdinalIgnoreCase);

                indexHeaders.Add((indexName, isUnique, isPrimaryKey));
            }
        }

        var indexes = new List<IndexSchema>(indexHeaders.Count);
        foreach (var header in indexHeaders)
        {
            cancellationToken.ThrowIfCancellationRequested();

            var columns = new List<string>();
            await using (var infoCommand = connection.CreateCommand())
            {
                infoCommand.CommandText = QueryIndexColumnsSql;
                infoCommand.Parameters.AddWithValue("@indexName", header.Name);

                await using var reader = await infoCommand.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
                while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
                {
                    var columnName = reader.IsDBNull(1) ? "<expresión>" : reader.GetString(1);
                    columns.Add(columnName);
                }
            }

            indexes.Add(new IndexSchema(
                Name: header.Name,
                Columns: columns,
                IsUnique: header.IsUnique,
                IsPrimaryKey: header.IsPrimaryKey));
        }

        return indexes;
    }

    private static async Task ReadForeignKeysAsync(
        SqliteConnection connection,
        ObjectBuilder source,
        Dictionary<string, ObjectBuilder> tablesByName,
        List<SchemaWarning> warnings,
        CancellationToken cancellationToken)
    {
        var groupedRows = new SortedDictionary<int, List<RawForeignKeyRow>>();

        await using (var command = connection.CreateCommand())
        {
            command.CommandText = QueryForeignKeysSql;
            command.Parameters.AddWithValue("@tableName", source.Name);

            await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
            while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
            {
                var id = reader.GetInt32(0);
                var seq = reader.GetInt32(1);
                var targetTable = reader.GetString(2);
                var fromColumn = reader.GetString(3);
                var toColumn = reader.IsDBNull(4) ? null : reader.GetString(4);
                var onUpdate = reader.IsDBNull(5) ? null : reader.GetString(5);
                var onDelete = reader.IsDBNull(6) ? null : reader.GetString(6);

                if (!groupedRows.TryGetValue(id, out var group))
                {
                    group = [];
                    groupedRows[id] = group;
                }

                group.Add(new RawForeignKeyRow(seq, targetTable, fromColumn, toColumn, onUpdate, onDelete));
            }
        }

        if (groupedRows.Count == 0)
        {
            return;
        }

        var sourceColumnsByName = source.Columns
            .ToDictionary(c => c.Name, StringComparer.OrdinalIgnoreCase);

        foreach (var (id, rows) in groupedRows)
        {
            var ordered = rows.OrderBy(r => r.Seq).ToArray();
            var first = ordered[0];

            var targetExists = tablesByName.TryGetValue(first.TargetTable, out var targetBuilder);
            var targetSchema = DefaultSchemaName;
            var targetTableName = targetExists && targetBuilder is not null ? targetBuilder.Name : first.TargetTable;
            var targetObjectId = targetExists && targetBuilder is not null
                ? targetBuilder.Id
                : BuildObjectId(first.TargetTable);

            if (!targetExists)
            {
                warnings.Add(new SchemaWarning(
                    Code: "ORPHAN_FOREIGN_KEY",
                    Message: $"La clave foránea de '{source.Name}' referencia la tabla inexistente '{first.TargetTable}'.",
                    ObjectId: source.Id));
            }

            string[] targetPkColumns = targetExists && targetBuilder is not null
                ? targetBuilder.Columns
                    .Where(c => c.IsPrimaryKey)
                    .OrderBy(c => c.PrimaryKeyOrdinal ?? int.MaxValue)
                    .ThenBy(c => c.Ordinal)
                    .Select(c => c.Name)
                    .ToArray()
                : [];

            var sourceCols = new List<string>(ordered.Length);
            var targetCols = new List<string>(ordered.Length);
            var isNullable = false;

            for (var i = 0; i < ordered.Length; i++)
            {
                var row = ordered[i];
                sourceCols.Add(row.FromColumn);
                source.ForeignKeyColumns.Add(row.FromColumn);

                if (sourceColumnsByName.TryGetValue(row.FromColumn, out var sourceColumn) && sourceColumn.IsNullable)
                {
                    isNullable = true;
                }

                if (row.ToColumn is not null)
                {
                    targetCols.Add(row.ToColumn);
                }
                else if (i < targetPkColumns.Length)
                {
                    targetCols.Add(targetPkColumns[i]);
                }
                else
                {
                    targetCols.Add(string.Empty);
                }
            }

            source.ForeignKeys.Add(new ForeignKeyRelation(
                Name: $"fk_{source.Name}_{id}",
                SourceObjectId: source.Id,
                SourceSchema: DefaultSchemaName,
                SourceTable: source.Name,
                SourceColumns: sourceCols,
                TargetObjectId: targetObjectId,
                TargetSchema: targetSchema,
                TargetTable: targetTableName,
                TargetColumns: targetCols,
                IsNullable: isNullable,
                OnDelete: first.OnDelete,
                OnUpdate: first.OnUpdate));
        }
    }

    private static string BuildObjectId(string name) => $"{DefaultSchemaName}.{name}";

    private static SchemaProviderException CreateInvalidDatabaseException() =>
        new(
            BridgeErrorCodes.InvalidDatabaseFile,
            "No se pudo abrir el archivo porque está dañado o no es una base SQLite válida. Verificá la ruta o elegí otro archivo.");

    private static SchemaProviderException TranslateSqliteException(SqliteException ex)
    {
        // SQLite error codes: 14 = SQLITE_CANTOPEN, 11 = SQLITE_CORRUPT, 26 = SQLITE_NOTADB, 23 = SQLITE_AUTH
        return ex.SqliteErrorCode switch
        {
            14 => new SchemaProviderException(
                BridgeErrorCodes.FileNotFound,
                "No se pudo abrir el archivo SQLite. Verificá que la ruta exista y sea accesible.",
                ex),
            23 => new SchemaProviderException(
                BridgeErrorCodes.AccessDenied,
                "No tenés permisos suficientes para abrir esta base SQLite en modo de solo lectura.",
                ex),
            11 or 26 => new SchemaProviderException(
                BridgeErrorCodes.InvalidDatabaseFile,
                "No se pudo abrir el archivo porque está dañado, cifrado o no es una base SQLite válida. Verificá la ruta o elegí otro archivo.",
                ex),
            _ => new SchemaProviderException(
                BridgeErrorCodes.InvalidDatabaseFile,
                "No se pudo leer la estructura de la base SQLite. Verificá que el archivo sea válido y no esté dañado.",
                ex),
        };
    }

    private sealed record CatalogEntry(string Type, string Name, string? Sql);

    private sealed record RawColumn(
        string Name,
        string DataType,
        bool IsNullable,
        bool IsPrimaryKey,
        int? PrimaryKeyOrdinal,
        int Ordinal,
        string? DefaultValue);

    private sealed record RawForeignKeyRow(
        int Seq,
        string TargetTable,
        string FromColumn,
        string? ToColumn,
        string? OnUpdate,
        string? OnDelete);

    private sealed class ObjectBuilder(
        string Id,
        string Name,
        SchemaObjectKind Kind,
        string? ViewSql,
        List<RawColumn> Columns,
        List<IndexSchema> Indexes,
        HashSet<string> UniqueSingleColumns,
        List<ForeignKeyRelation> ForeignKeys)
    {
        public string Id { get; } = Id;
        public string Name { get; } = Name;
        public SchemaObjectKind Kind { get; } = Kind;
        public string? ViewSql { get; } = ViewSql;
        public List<RawColumn> Columns { get; } = Columns;
        public List<IndexSchema> Indexes { get; } = Indexes;
        public HashSet<string> UniqueSingleColumns { get; } = UniqueSingleColumns;
        public HashSet<string> ForeignKeyColumns { get; } = new(StringComparer.OrdinalIgnoreCase);
        public List<ForeignKeyRelation> ForeignKeys { get; } = ForeignKeys;

        public SchemaObject Build()
        {
            var finalColumns = Columns
                .Select(c => new ColumnSchema(
                    Name: c.Name,
                    DataType: c.DataType,
                    IsNullable: c.IsNullable,
                    IsPrimaryKey: c.IsPrimaryKey,
                    PrimaryKeyOrdinal: c.PrimaryKeyOrdinal,
                    IsForeignKey: ForeignKeyColumns.Contains(c.Name),
                    IsUnique: UniqueSingleColumns.Contains(c.Name),
                    Ordinal: c.Ordinal,
                    DefaultValue: c.DefaultValue))
                .ToArray();

            return new SchemaObject(
                Id: Id,
                Schema: DefaultSchemaName,
                Name: Name,
                Kind: Kind,
                Columns: finalColumns,
                ForeignKeys: ForeignKeys,
                Indexes: Indexes,
                ViewSql: ViewSql);
        }
    }
}
