namespace DbView.Core.Bridge;

/// <summary>
/// Handles a single allowlisted command type from the UI bridge.
/// </summary>
public interface IBridgeCommandHandler
{
    string CommandType { get; }

    Task<BridgeCommandResult> HandleAsync(
        BridgeEnvelope request,
        BridgeRequestContext context,
        CancellationToken cancellationToken);
}
