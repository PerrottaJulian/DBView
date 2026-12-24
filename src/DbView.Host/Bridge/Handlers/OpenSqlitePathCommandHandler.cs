using System.Text.Json;
using DbView.Core.Bridge;
using DbView.Core.Connections;
using DbView.Core.Schema;

namespace DbView.Host.Bridge.Handlers;

/// <summary>
/// Opens a SQLite database from an explicit local path (for example, a recent connection entry).
/// </summary>
public sealed class OpenSqlitePathCommandHandler : IBridgeCommandHandler
{
    private readonly ISchemaProvider _schemaProvider;
    private readonly IRecentConnectionsStore _recentsStore;

    public OpenSqlitePathCommandHandler(
        ISchemaProvider schemaProvider,
        IRecentConnectionsStore recentsStore)
    {
        ArgumentNullException.ThrowIfNull(schemaProvider);
        ArgumentNullException.ThrowIfNull(recentsStore);

        _schemaProvider = schemaProvider;
        _recentsStore = recentsStore;
    }

    public string CommandType => BridgeMessageTypes.SqliteOpenPath;

    public async Task<BridgeCommandResult> HandleAsync(
        BridgeEnvelope request,
        BridgeRequestContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (request.Payload is not { ValueKind: JsonValueKind.Object } payloadElement)
        {
            return BridgeCommandResult.Failure(
                BridgeErrorCodes.InvalidPayload,
                "Falta la ruta del archivo SQLite en la solicitud.");
        }

        OpenSqlitePathPayload? payload;
        try
        {
            payload = payloadElement.Deserialize<OpenSqlitePathPayload>(BridgeJsonOptions.Default);
        }
        catch (JsonException)
        {
            return BridgeCommandResult.Failure(
                BridgeErrorCodes.InvalidPayload,
                "La estructura de la ruta solicitada no es válida.");
        }

        return await SqliteOpenFlow.OpenValidatedPathAsync(
            payload?.Path,
            requireAllowedExtension: false,
            _schemaProvider,
            _recentsStore,
            cancellationToken).ConfigureAwait(false);
    }
}
