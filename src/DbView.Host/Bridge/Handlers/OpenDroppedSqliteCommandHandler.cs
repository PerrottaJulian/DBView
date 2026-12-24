using DbView.Core.Bridge;
using DbView.Core.Connections;
using DbView.Core.Schema;

namespace DbView.Host.Bridge.Handlers;

/// <summary>
/// Opens a SQLite file dropped onto WebView2 using the host-verified path extracted from <c>CoreWebView2File</c>.
/// </summary>
public sealed class OpenDroppedSqliteCommandHandler : IBridgeCommandHandler
{
    private readonly ISchemaProvider _schemaProvider;
    private readonly IRecentConnectionsStore _recentsStore;

    public OpenDroppedSqliteCommandHandler(
        ISchemaProvider schemaProvider,
        IRecentConnectionsStore recentsStore)
    {
        ArgumentNullException.ThrowIfNull(schemaProvider);
        ArgumentNullException.ThrowIfNull(recentsStore);

        _schemaProvider = schemaProvider;
        _recentsStore = recentsStore;
    }

    public string CommandType => BridgeMessageTypes.SqliteOpenDropped;

    public async Task<BridgeCommandResult> HandleAsync(
        BridgeEnvelope request,
        BridgeRequestContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (context.DroppedFilePaths.Count == 0)
        {
            return BridgeCommandResult.Failure(
                BridgeErrorCodes.NoDroppedFile,
                "No se recibió ningún archivo local válido al arrastrar y soltar.");
        }

        return await SqliteOpenFlow.OpenValidatedPathAsync(
            context.DroppedFilePaths[0],
            requireAllowedExtension: true,
            _schemaProvider,
            _recentsStore,
            cancellationToken).ConfigureAwait(false);
    }
}
