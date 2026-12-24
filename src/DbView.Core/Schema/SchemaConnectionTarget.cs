namespace DbView.Core.Schema;

/// <summary>
/// Describes a target data source passed to an <see cref="ISchemaProvider"/>.
/// </summary>
public sealed record SchemaConnectionTarget(
    string Engine,
    string DataSource);
