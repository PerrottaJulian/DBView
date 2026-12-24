namespace DbView.Core.Schema;

/// <summary>
/// Canonical, engine-agnostic database schema metadata model consumed by the desktop UI.
/// </summary>
public sealed record DatabaseSchema(
    string Name,
    string Engine,
    string SourceLabel,
    string? SchemaVersion,
    DateTimeOffset LoadedAtUtc,
    IReadOnlyList<SchemaObject> Objects,
    IReadOnlyList<SchemaWarning> Warnings);

/// <summary>
/// Represents a table or view within a database schema.
/// </summary>
public sealed record SchemaObject(
    string Id,
    string Schema,
    string Name,
    SchemaObjectKind Kind,
    IReadOnlyList<ColumnSchema> Columns,
    IReadOnlyList<ForeignKeyRelation> ForeignKeys,
    IReadOnlyList<IndexSchema> Indexes,
    string? ViewSql = null,
    string? Comment = null);

/// <summary>
/// Column metadata for a table or view.
/// </summary>
public sealed record ColumnSchema(
    string Name,
    string DataType,
    bool IsNullable,
    bool IsPrimaryKey,
    int? PrimaryKeyOrdinal,
    bool IsForeignKey,
    bool IsUnique,
    int Ordinal,
    string? DefaultValue = null,
    string? Comment = null);

/// <summary>
/// Foreign key relationship originating from a table and referencing a target table/columns.
/// </summary>
public sealed record ForeignKeyRelation(
    string Name,
    string SourceObjectId,
    string SourceSchema,
    string SourceTable,
    IReadOnlyList<string> SourceColumns,
    string TargetObjectId,
    string TargetSchema,
    string TargetTable,
    IReadOnlyList<string> TargetColumns,
    bool IsNullable,
    string? OnDelete = null,
    string? OnUpdate = null);

/// <summary>
/// Index or unique constraint metadata associated with a table.
/// </summary>
public sealed record IndexSchema(
    string Name,
    IReadOnlyList<string> Columns,
    bool IsUnique,
    bool IsPrimaryKey);

/// <summary>
/// Non-fatal warning emitted during schema introspection (for example, a broken view or orphan foreign key).
/// </summary>
public sealed record SchemaWarning(
    string Code,
    string Message,
    string? ObjectId = null);
