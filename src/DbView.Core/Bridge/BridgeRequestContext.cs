namespace DbView.Core.Bridge;

/// <summary>
/// Host-verified context attached to an incoming bridge request (never forged by JS payloads).
/// </summary>
public sealed record BridgeRequestContext(IReadOnlyList<string> DroppedFilePaths)
{
    public static BridgeRequestContext Empty { get; } = new([]);
}
