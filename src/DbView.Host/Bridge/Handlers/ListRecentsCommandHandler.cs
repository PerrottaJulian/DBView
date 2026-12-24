using DbView.Core.Bridge;
using DbView.Core.Connections;

namespace DbView.Host.Bridge.Handlers;

/// <summary>
/// Lists recently opened non-sensitive database entries.
/// </summary>
public sealed class ListRecentsCommandHandler : IBridgeCommandHandler
{
    private readonly IRecentConnectionsStore _recentsStore;

    public ListRecentsCommandHandler(IRecentConnectionsStore recentsStore)
    {
        ArgumentNullException.ThrowIfNull(recentsStore);
        _recentsStore = recentsStore;
    }

    public string CommandType => BridgeMessageTypes.RecentsList;

    public async Task<BridgeCommandResult> HandleAsync(
        BridgeEnvelope request,
        BridgeRequestContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var items = await _recentsStore.ListAsync(cancellationToken).ConfigureAwait(false);
        return BridgeCommandResult.Success(
            BridgeMessageTypes.RecentsListed,
            new RecentsListedPayload(items));
    }
}
