using DbView.Core.Bridge;
using DbView.Core.Connections;
using DbView.Core.Schema;
using DbView.Host.Security;

namespace DbView.Host.Bridge.Handlers;

/// <summary>
/// Shared helper executing validated SQLite read-only schema loading and recent-entry recording.
/// </summary>
internal static class SqliteOpenFlow
{
    public static async Task<BridgeCommandResult> OpenValidatedPathAsync(
        string? rawPath,
        bool requireAllowedExtension,
        ISchemaProvider schemaProvider,
        IRecentConnectionsStore recentsStore,
        CancellationToken cancellationToken)
    {
        if (!SqlitePathValidator.TryValidateExistingFilePath(rawPath, out var fullPath, out var errorCode, out var errorMessage))
        {
            return BridgeCommandResult.Failure(errorCode, errorMessage);
        }

        if (requireAllowedExtension && !SqlitePathValidator.IsAllowedDroppedExtension(fullPath))
        {
            return BridgeCommandResult.Failure(
                BridgeErrorCodes.UnsupportedFileType,
                "Solo se admiten archivos SQLite (.sqlite, .db, .sqlite3 o .db3) al arrastrar y soltar.");
        }

        var target = new SchemaConnectionTarget(DatabaseEngines.Sqlite, fullPath);
        var schema = await schemaProvider.ReadSchemaAsync(target, cancellationToken).ConfigureAwait(false);
        var recentEntry = await recentsStore.RecordAsync(
            DatabaseEngines.Sqlite,
            fullPath,
            schema.Name,
            cancellationToken).ConfigureAwait(false);

        return BridgeCommandResult.Success(
            BridgeMessageTypes.SqliteOpened,
            new SqliteOpenedPayload(schema, recentEntry));
    }
}
