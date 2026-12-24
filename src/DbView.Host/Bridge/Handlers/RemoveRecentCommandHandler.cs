using System.Text.Json;
using DbView.Core.Bridge;
using DbView.Core.Connections;

namespace DbView.Host.Bridge.Handlers;

/// <summary>
/// Removes a recent connection shortcut without deleting the underlying database file.
/// </summary>
public sealed class RemoveRecentCommandHandler : IBridgeCommandHandler
{
    private readonly IRecentConnectionsStore _recentsStore;

    public RemoveRecentCommandHandler(IRecentConnectionsStore recentsStore)
    {
        ArgumentNullException.ThrowIfNull(recentsStore);
        _recentsStore = recentsStore;
    }

    public string CommandType => BridgeMessageTypes.RecentsRemove;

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
                "Falta el identificador de la conexión reciente a quitar.");
        }

        RemoveRecentPayload? payload;
        try
        {
            payload = payloadElement.Deserialize<RemoveRecentPayload>(BridgeJsonOptions.Default);
        }
        catch (JsonException)
        {
            return BridgeCommandResult.Failure(
                BridgeErrorCodes.InvalidPayload,
                "La estructura de la solicitud para quitar el reciente no es válida.");
        }

        if (string.IsNullOrWhiteSpace(payload?.Id))
        {
            return BridgeCommandResult.Failure(
                BridgeErrorCodes.InvalidPayload,
                "El identificador de la conexión reciente no puede estar vacío.");
        }

        var removed = await _recentsStore.RemoveAsync(payload.Id, cancellationToken).ConfigureAwait(false);
        return BridgeCommandResult.Success(
            BridgeMessageTypes.RecentsRemoved,
            new RecentsRemovedPayload(payload.Id, removed));
    }
}
