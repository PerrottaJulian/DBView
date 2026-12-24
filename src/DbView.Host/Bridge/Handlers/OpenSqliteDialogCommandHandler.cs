using DbView.Core.Bridge;
using DbView.Core.Connections;
using DbView.Core.Schema;
using DbView.Host.Host;

namespace DbView.Host.Bridge.Handlers;

/// <summary>
/// Opens a native Windows file picker for SQLite databases and returns the loaded schema.
/// </summary>
public sealed class OpenSqliteDialogCommandHandler : IBridgeCommandHandler
{
    private readonly IFileDialogService _fileDialogService;
    private readonly ISchemaProvider _schemaProvider;
    private readonly IRecentConnectionsStore _recentsStore;

    public OpenSqliteDialogCommandHandler(
        IFileDialogService fileDialogService,
        ISchemaProvider schemaProvider,
        IRecentConnectionsStore recentsStore)
    {
        ArgumentNullException.ThrowIfNull(fileDialogService);
        ArgumentNullException.ThrowIfNull(schemaProvider);
        ArgumentNullException.ThrowIfNull(recentsStore);

        _fileDialogService = fileDialogService;
        _schemaProvider = schemaProvider;
        _recentsStore = recentsStore;
    }

    public string CommandType => BridgeMessageTypes.SqlitePickAndOpen;

    public async Task<BridgeCommandResult> HandleAsync(
        BridgeEnvelope request,
        BridgeRequestContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var selectedPath = await _fileDialogService.PickSqliteFileAsync(cancellationToken).ConfigureAwait(false);
        if (string.IsNullOrWhiteSpace(selectedPath))
        {
            return BridgeCommandResult.Success(
                BridgeMessageTypes.SqliteCancelled,
                new SqliteCancelledPayload(Cancelled: true));
        }

        return await SqliteOpenFlow.OpenValidatedPathAsync(
            selectedPath,
            requireAllowedExtension: false,
            _schemaProvider,
            _recentsStore,
            cancellationToken).ConfigureAwait(false);
    }
}
