namespace DbView.Core.Schema;

/// <summary>
/// Reads structural metadata from a database engine in strictly read-only mode.
/// </summary>
public interface ISchemaProvider
{
    string Engine { get; }

    Task<DatabaseSchema> ReadSchemaAsync(
        SchemaConnectionTarget target,
        CancellationToken cancellationToken);
}
